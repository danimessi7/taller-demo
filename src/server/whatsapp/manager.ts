/**
 * Gestor de WhatsApp (Baileys). Una sola instancia por proceso, creada por
 * server.ts y guardada en globalThis.__taller.services.whatsapp.
 *
 * - Sesión en disco (data/whatsapp-session) para sobrevivir a los reinicios.
 * - Reconexión automática con espera creciente.
 * - El código QR se convierte en imagen y se publica en el bus de eventos.
 */
import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import path from "node:path";
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  isJidBroadcast,
  isJidGroup,
  isJidNewsletter,
  isJidStatusBroadcast,
  isLidUser,
  isPnUser,
  jidDecode,
  useMultiFileAuthState as loadAuthState,
  type WAMessage,
  type WASocket,
} from "baileys";
import pino from "pino";
import QRCode from "qrcode";
import type { MessageType } from "@/generated/prisma/enums";
import { getPrisma, runtime } from "../runtime";
import { emit } from "../crm";
import { handleInbound } from "../inbox";
import type { WaSnapshot, WaStatus, WhatsAppApi } from "./types";

const SESSION_DIR = path.join(process.cwd(), "data", "whatsapp-session");
const logger = pino({ level: process.env.WA_LOG_LEVEL ?? "warn" });

function userPart(jid: string | null | undefined) {
  if (!jid) return null;
  return jidDecode(jid)?.user ?? null;
}

function ignoredJid(jid: string | null | undefined) {
  if (!jid) return true;
  return Boolean(isJidGroup(jid) || isJidBroadcast(jid) || isJidStatusBroadcast(jid) || isJidNewsletter(jid));
}

/** Tipo y texto de un mensaje de WhatsApp. null = no es un mensaje para la bandeja. */
function parseContent(msg: WAMessage): { type: MessageType; body: string } | null {
  const m = msg.message;
  if (!m) return null;
  if (m.protocolMessage || m.reactionMessage || m.senderKeyDistributionMessage && Object.keys(m).length === 1) return null;
  if (m.conversation) return { type: "TEXTO", body: m.conversation };
  if (m.extendedTextMessage?.text) return { type: "TEXTO", body: m.extendedTextMessage.text };
  if (m.audioMessage) return { type: "AUDIO", body: "" };
  if (m.imageMessage) return { type: "IMAGEN", body: m.imageMessage.caption ?? "" };
  if (m.videoMessage) return { type: "OTRO", body: "[Vídeo]" + (m.videoMessage.caption ? " " + m.videoMessage.caption : "") };
  if (m.documentMessage || m.documentWithCaptionMessage) return { type: "OTRO", body: "[Documento]" };
  if (m.stickerMessage) return { type: "OTRO", body: "[Sticker]" };
  if (m.locationMessage || m.liveLocationMessage) return { type: "OTRO", body: "[Ubicación]" };
  if (m.contactMessage || m.contactsArrayMessage) return { type: "OTRO", body: "[Contacto]" };
  if (m.buttonsResponseMessage?.selectedDisplayText) return { type: "TEXTO", body: m.buttonsResponseMessage.selectedDisplayText };
  if (m.listResponseMessage?.title) return { type: "TEXTO", body: m.listResponseMessage.title };
  if (m.ephemeralMessage?.message || m.viewOnceMessage?.message || m.viewOnceMessageV2?.message) {
    const inner = m.ephemeralMessage?.message ?? m.viewOnceMessage?.message ?? m.viewOnceMessageV2?.message;
    return parseContent({ ...msg, message: inner });
  }
  return null;
}

class WhatsAppManager implements WhatsAppApi {
  private sock: WASocket | null = null;
  private status: WaStatus = "DESCONECTADO";
  private qr: string | null = null;
  private phone: string | null = null;
  private lastError: string | null = null;
  private retries = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private connecting = false;
  private stopped = false;
  private sentIds = new Set<string>();
  private qrCount = 0;

  snapshot(): WaSnapshot {
    return { status: this.status, qr: this.qr, phone: this.phone, lastError: this.lastError };
  }

  private async setStatus(status: WaStatus, extra: { qr?: string | null; phone?: string | null; error?: string | null } = {}) {
    this.status = status;
    if (extra.qr !== undefined) this.qr = extra.qr;
    if (extra.phone !== undefined) this.phone = extra.phone;
    if (extra.error !== undefined) this.lastError = extra.error;
    emit("whatsapp", { status: this.status, phone: this.phone, hasQr: Boolean(this.qr) });
    try {
      await getPrisma().whatsAppState.upsert({
        where: { id: 1 },
        update: { status, phoneNumber: this.phone, ...(status === "CONECTADO" ? { lastConnectedAt: new Date() } : {}) },
        create: { id: 1, status, phoneNumber: this.phone },
      });
    } catch (err) {
      logger.error({ err }, "No se pudo guardar el estado de WhatsApp");
    }
  }

  async connect() {
    this.qrCount = 0;
    if (this.connecting || this.status === "CONECTADO") return;
    this.stopped = false;
    this.connecting = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    try {
      await this.open();
    } catch (err) {
      console.error("[whatsapp] Error al conectar:", err);
      await this.setStatus("DESCONECTADO", { error: "No se pudo conectar con WhatsApp", qr: null });
      this.scheduleReconnect();
    } finally {
      this.connecting = false;
    }
  }

  /** Reintento interno: no reinicia el contador de QR. */
  private async reconnect() {
    if (this.stopped || this.connecting) return;
    this.connecting = true;
    try {
      await this.open();
    } catch (err) {
      console.error("[whatsapp] Error al reconectar:", err);
      this.scheduleReconnect();
    } finally {
      this.connecting = false;
    }
  }

  private async open() {
    const { state, saveCreds } = await loadAuthState(SESSION_DIR);
    let version: [number, number, number] | undefined;
    try {
      version = (await fetchLatestBaileysVersion()).version;
    } catch {
      // Sin red hacia la lista de versiones: Baileys usa la suya
    }

    // Cierra un socket anterior, si lo hubiera
    if (this.sock) {
      this.sock.ev.removeAllListeners("connection.update");
      this.sock.end(undefined).catch(() => {});
    }

    const sock = makeWASocket({
      auth: state,
      version,
      logger,
      browser: Browsers.ubuntu("[taller demo]"),
      markOnlineOnConnect: false,
      syncFullHistory: false,
      emitOwnEvents: false,
      shouldIgnoreJid: (jid) => ignoredJid(jid),
    });
    this.sock = sock;

    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", async (u) => {
      if (u.qr) {
        // Si nadie escanea en unos minutos, se para y espera a que pulsen «Conectar»
        if (++this.qrCount > 8) {
          this.stopped = true;
          this.qrCount = 0;
          sock.end(undefined).catch(() => {});
          await this.setStatus("DESCONECTADO", { qr: null, error: "El código QR caducó. Pulsa «Conectar» para generar otro." });
          return;
        }
        const dataUrl = await QRCode.toDataURL(u.qr, { margin: 1, width: 320 });
        await this.setStatus("ESPERANDO_QR", { qr: dataUrl, error: null });
      }
      if (u.connection === "open") {
        this.retries = 0;
        this.qrCount = 0;
        const phone = userPart(sock.user?.id)?.split(":")[0] ?? null;
        await this.setStatus("CONECTADO", { qr: null, phone, error: null });
        console.log(`[whatsapp] Conectado como +${phone}`);
      }
      if (u.connection === "close") {
        const code = (u.lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode;
        if (this.sock !== sock) return; // socket viejo
        if (code === DisconnectReason.loggedOut) {
          console.warn("[whatsapp] Sesión cerrada desde el móvil: hace falta escanear el QR de nuevo");
          await rm(SESSION_DIR, { recursive: true, force: true });
          await this.setStatus("DESCONECTADO", { qr: null, phone: null, error: "La sesión se cerró desde el móvil" });
          if (!this.stopped) this.scheduleReconnect(1000);
        } else if (code === DisconnectReason.connectionReplaced) {
          await this.setStatus("DESCONECTADO", { qr: null, error: "Se abrió WhatsApp Web en otro sitio con esta sesión" });
        } else if (!this.stopped) {
          await this.setStatus(this.status === "ESPERANDO_QR" ? "ESPERANDO_QR" : "DESCONECTADO", {
            error: code === DisconnectReason.restartRequired ? null : `Conexión perdida (código ${code ?? "?"}), reconectando…`,
          });
          this.scheduleReconnect(code === DisconnectReason.restartRequired ? 0 : undefined);
        }
      }
    });

    sock.ev.on("messages.upsert", async ({ messages, type }) => {
      if (type !== "notify" && type !== "append") return;
      for (const msg of messages) {
        try {
          await this.onMessage(msg, type);
        } catch (err) {
          console.error("[whatsapp] Error al procesar un mensaje:", err);
        }
      }
    });
  }

  private async onMessage(msg: WAMessage, type: "notify" | "append") {
    const key = msg.key;
    const remote = key.remoteJid;
    if (!key.id || !remote || ignoredJid(remote)) return;
    if (key.fromMe && this.sentIds.has(key.id)) return;
    // Mensajes antiguos que llegan al sincronizar: solo los de las últimas 24 h
    const ts = new Date(Number(msg.messageTimestamp ?? Date.now() / 1000) * 1000);
    if (type === "append" && Date.now() - ts.getTime() > 24 * 3600_000) return;

    const content = parseContent(msg);
    if (!content) return;

    const alt = key.remoteJidAlt;
    const pnJid = isPnUser(remote) ? remote : isPnUser(alt) ? alt : null;
    const lidJid = isLidUser(remote) ? remote : isLidUser(alt) ? alt : null;

    await handleInbound({
      waMessageId: key.id,
      jid: remote,
      phone: userPart(pnJid),
      lid: userPart(lidJid),
      pushName: key.fromMe ? null : (msg.pushName ?? null),
      type: content.type,
      body: content.body,
      timestamp: ts,
      fromMe: Boolean(key.fromMe),
    });
  }

  private scheduleReconnect(delay?: number) {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    const wait = delay ?? Math.min(60_000, 2000 * 2 ** this.retries);
    this.retries++;
    this.reconnectTimer = setTimeout(() => void this.reconnect(), wait);
  }

  async logout() {
    this.stopped = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    const sock = this.sock;
    this.sock = null;
    try {
      await sock?.logout();
    } catch {
      sock?.end(undefined).catch(() => {});
    }
    await rm(SESSION_DIR, { recursive: true, force: true });
    await this.setStatus("DESCONECTADO", { qr: null, phone: null, error: null });
  }

  /** Cierra el socket sin cerrar la sesión (al parar el servidor). */
  async shutdown() {
    this.stopped = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.sock?.end(undefined).catch(() => {});
    this.sock = null;
  }

  private requireSock() {
    if (!this.sock || this.status !== "CONECTADO") throw new Error("WhatsApp no está conectado");
    return this.sock;
  }

  async sendText(jid: string, text: string) {
    const sent = await this.requireSock().sendMessage(jid, { text });
    const id = sent?.key.id ?? null;
    if (id) {
      this.sentIds.add(id);
      if (this.sentIds.size > 500) this.sentIds.delete(this.sentIds.values().next().value!);
    }
    return id;
  }

  async setTyping(jid: string, typing: boolean) {
    try {
      await this.requireSock().sendPresenceUpdate(typing ? "composing" : "paused", jid);
    } catch {
      // no es importante
    }
  }

  async markRead(jid: string, messageIds: string[]) {
    if (!messageIds.length) return;
    try {
      await this.requireSock().readMessages(messageIds.map((id) => ({ remoteJid: jid, id, fromMe: false })));
    } catch {
      // no es importante
    }
  }
}

/** Crea (una vez) y arranca el gestor. Si hay sesión guardada, reconecta solo. */
export async function startWhatsApp() {
  const rt = runtime();
  let wa = rt.services.whatsapp as WhatsAppManager | undefined;
  if (!wa) {
    wa = new WhatsAppManager();
    rt.services.whatsapp = wa;
  }
  // Solo reconecta solo si ya hay una sesión guardada; si no, espera a «Conectar»
  if (existsSync(path.join(SESSION_DIR, "creds.json"))) await wa.connect();
  else await wa["setStatus"]("DESCONECTADO", { qr: null });
  return wa;
}

export async function stopWhatsApp() {
  const wa = runtime().services.whatsapp as WhatsAppManager | undefined;
  await wa?.shutdown();
}
