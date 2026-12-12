import { getPrisma, runtime } from "../runtime";
import { emit } from "../crm";
import { sendToConversation } from "../inbox";
import { getWhatsApp } from "../whatsapp/client";
import { buildSystemPrompt } from "./prompt";
import { chatCompletion, hasApiKey, type ChatMessage } from "./openrouter";
import { TOOL_DEFS, runTool, type ToolContext } from "./tools";
import type { AiLogLevel } from "@/generated/prisma/enums";

/**
 * Motor del asistente: espera unos segundos a que el cliente termine de
 * escribir (debounce), lee la conversación y responde por WhatsApp.
 */

export const MAX_TOOL_CALLS = 5;
const HISTORY = 20;
const MEDIA_REPLY =
  "Perdona, no puedo escuchar audios ni ver imágenes o archivos. ¿Me lo puedes escribir? Así te ayudo mejor.";

export type ToolTrace = { name: string; args: string; result: unknown };
export type ReplyResult = {
  text: string;
  tools: ToolTrace[];
  handedOver?: { reason: string; urgent: boolean };
  tokens?: { prompt?: number; completion?: number };
  durationMs: number;
};

export async function aiLog(level: AiLogLevel, kind: string, message: string, extra: { conversationId?: string | null; detail?: unknown; durationMs?: number } = {}) {
  try {
    await getPrisma().aiLog.create({
      data: {
        level,
        kind,
        message: message.slice(0, 500),
        conversationId: extra.conversationId ?? null,
        detail: extra.detail === undefined ? null : JSON.stringify(extra.detail, null, 2).slice(0, 20_000),
        durationMs: extra.durationMs ?? null,
      },
    });
    emit("ailog", { level });
  } catch (err) {
    console.error("[ia] no se pudo guardar el registro", err);
  }
}

function cleanText(text: string) {
  return text
    .replace(/\*\*(.+?)\*\*/g, "*$1*")
    .replace(/^#+\s*/gm, "")
    .trim();
}

/** Genera la respuesta del asistente a partir del historial (usado por WhatsApp y por el chat de prueba). */
export async function generateReply(opts: { contactId: string | null; conversationId: string | null; history: ChatMessage[]; test: boolean }): Promise<ReplyResult> {
  const started = Date.now();
  const settings = await getPrisma().aiSettings.findUniqueOrThrow({ where: { id: 1 } });
  if (!settings.model) throw new Error("No hay ningún modelo elegido. Elige uno en Asistente de IA › Modelo.");
  const ctx: ToolContext = { contactId: opts.contactId, conversationId: opts.conversationId, test: opts.test };
  const messages: ChatMessage[] = [{ role: "system", content: await buildSystemPrompt(opts.contactId) }, ...opts.history];
  const tools: ToolTrace[] = [];
  const tokens = { prompt: 0, completion: 0 };

  for (let round = 0; round <= MAX_TOOL_CALLS; round++) {
    const allowTools = tools.length < MAX_TOOL_CALLS;
    const { message, usage } = await chatCompletion({
      model: settings.model,
      messages,
      temperature: settings.temperature,
      tools: allowTools ? TOOL_DEFS : undefined,
    });
    tokens.prompt += usage?.prompt_tokens ?? 0;
    tokens.completion += usage?.completion_tokens ?? 0;
    const calls = allowTools ? (message.tool_calls ?? []).slice(0, MAX_TOOL_CALLS - tools.length) : [];
    if (calls.length === 0) {
      const text = cleanText(message.content ?? "");
      return { text, tools, handedOver: ctx.handedOver, tokens, durationMs: Date.now() - started };
    }
    messages.push({ role: "assistant", content: message.content ?? null, tool_calls: calls });
    for (const call of calls) {
      let result: unknown;
      try {
        result = await runTool(call.function.name, call.function.arguments, ctx);
      } catch (err) {
        result = { ok: false, error: err instanceof Error ? err.message : String(err) };
      }
      tools.push({ name: call.function.name, args: call.function.arguments, result });
      messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
    }
  }
  return { text: "", tools, handedOver: ctx.handedOver, tokens, durationMs: Date.now() - started };
}

type ConvState = { timer?: NodeJS.Timeout; running: boolean; again: boolean };

class AiEngine {
  private states = new Map<string, ConvState>();
  private lastKeyWarning = 0;

  /** Llamado por la bandeja con cada mensaje entrante. */
  schedule(conversationId: string) {
    const state = this.states.get(conversationId) ?? { running: false, again: false };
    this.states.set(conversationId, state);
    if (state.timer) clearTimeout(state.timer);
    void getPrisma()
      .aiSettings.findUnique({ where: { id: 1 }, select: { replyDelaySeconds: true, enabled: true } })
      .then((s) => {
        if (!s?.enabled) return;
        const delay = Math.min(Math.max(s.replyDelaySeconds ?? 8, 0), 120) * 1000;
        if (state.timer) clearTimeout(state.timer);
        state.timer = setTimeout(() => void this.fire(conversationId), delay);
      });
  }

  private async fire(conversationId: string) {
    const state = this.states.get(conversationId);
    if (!state) return;
    state.timer = undefined;
    if (state.running) {
      state.again = true;
      return;
    }
    state.running = true;
    try {
      await this.process(conversationId);
    } catch (err) {
      await aiLog("ERROR", "error", err instanceof Error ? err.message : String(err), {
        conversationId,
        detail: err instanceof Error ? { stack: err.stack } : undefined,
      });
    } finally {
      state.running = false;
      if (state.again) {
        state.again = false;
        void this.fire(conversationId);
      } else if (!state.timer) this.states.delete(conversationId);
    }
  }

  private async process(conversationId: string) {
    const prisma = getPrisma();
    const [settings, conv] = await Promise.all([
      prisma.aiSettings.findUniqueOrThrow({ where: { id: 1 } }),
      prisma.conversation.findUnique({ where: { id: conversationId } }),
    ]);
    if (!settings.enabled || !conv || !conv.aiEnabled || conv.status !== "ABIERTA") return;
    if (!hasApiKey()) {
      if (Date.now() - this.lastKeyWarning > 10 * 60_000) {
        this.lastKeyWarning = Date.now();
        await aiLog("AVISO", "configuracion", "El asistente está activado pero falta OPENROUTER_API_KEY en el archivo .env", { conversationId });
      }
      return;
    }
    const wa = getWhatsApp();
    if (!wa || wa.snapshot().status !== "CONECTADO") return;
    const allowed = settings.testNumbers.split(",").map((n) => n.trim()).filter(Boolean);
    if (allowed.length) {
      const contact = await prisma.contact.findUnique({ where: { id: conv.contactId }, select: { phone: true } });
      if (!contact?.phone || !allowed.includes(contact.phone)) return;
    }

    const recent = await prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: "desc" },
      take: HISTORY,
      include: { authorUser: { select: { name: true } } },
    });
    recent.reverse();
    // Solo responde si lo último es del cliente
    const lastOut = recent.findLastIndex((m) => m.direction === "SALIENTE");
    const pending = recent.slice(lastOut + 1);
    if (pending.length === 0) return;

    const jid = conv.waJid;
    // Solo audios o imágenes: se pide que lo escriba, sin gastar una llamada al modelo
    if (pending.every((m) => m.type !== "TEXTO")) {
      const r = await sendToConversation(conversationId, MEDIA_REPLY, "IA");
      await aiLog(r.ok ? "INFO" : "ERROR", "respuesta", r.ok ? "Pidió al cliente que escriba en vez de mandar audio o imagen" : `No se pudo enviar: ${r.error}`, { conversationId });
      return;
    }

    const history: ChatMessage[] = recent.map((m) => {
      const media = m.type === "AUDIO" ? "[El cliente envió un audio]" : m.type === "IMAGEN" ? "[El cliente envió una imagen]" : m.type === "OTRO" ? "[El cliente envió un archivo]" : "";
      if (m.direction === "ENTRANTE") return { role: "user", content: [media, m.body].filter(Boolean).join(" ") || "(mensaje vacío)" };
      const prefix = m.author === "EMPLEADO" ? `(Respondió ${m.authorUser?.name ?? "una persona del taller"}) ` : "";
      return { role: "assistant", content: prefix + m.body };
    });

    if (jid) await wa.setTyping(jid, true).catch(() => {});
    let result: ReplyResult;
    try {
      result = await generateReply({ contactId: conv.contactId, conversationId, history, test: false });
    } finally {
      if (jid) await wa.setTyping(jid, false).catch(() => {});
    }

    // Si mientras pensaba alguien del equipo respondió o pausó la IA, no se envía
    const fresh = await prisma.conversation.findUnique({ where: { id: conversationId }, select: { aiEnabled: true } });
    const newer = await prisma.message.count({ where: { conversationId, direction: "SALIENTE", createdAt: { gt: pending[pending.length - 1].createdAt } } });
    if (!fresh?.aiEnabled || newer > 0) {
      await aiLog("AVISO", "omitida", "Respuesta descartada: una persona respondió o pausó la IA mientras tanto", { conversationId, detail: { texto: result.text } });
      return;
    }

    if (result.text) {
      const r = await sendToConversation(conversationId, result.text, "IA");
      if (!r.ok) {
        await aiLog("ERROR", "envio", `No se pudo enviar la respuesta: ${r.error}`, { conversationId, detail: { texto: result.text } });
        return;
      }
    }
    if (result.handedOver) {
      await prisma.conversation.update({
        where: { id: conversationId },
        data: {
          aiEnabled: false,
          needsAttention: true,
          attentionReason: `${result.handedOver.urgent ? "Urgente: " : ""}${result.handedOver.reason}`.slice(0, 200),
        },
      });
      emit("conversation", { id: conversationId });
    }
    await aiLog(result.handedOver?.urgent ? "AVISO" : "INFO", "respuesta", result.handedOver ? `Respondió y pasó la conversación a una persona: ${result.handedOver.reason}` : `Respondió${result.tools.length ? ` usando ${result.tools.map((t) => t.name).join(", ")}` : ""}`, {
      conversationId,
      durationMs: result.durationMs,
      detail: { modelo: settings.model, texto: result.text, herramientas: result.tools, tokens: result.tokens },
    });
  }

  stop() {
    for (const s of this.states.values()) if (s.timer) clearTimeout(s.timer);
    this.states.clear();
  }
}

export function startAi() {
  const rt = runtime();
  const engine = (rt.services.ai as AiEngine | undefined) ?? new AiEngine();
  rt.services.ai = engine;
  rt.services.onInbound = (conversationId: string) => engine.schedule(conversationId);
}

export function stopAi() {
  const rt = runtime();
  (rt.services.ai as AiEngine | undefined)?.stop();
  rt.services.onInbound = undefined;
}
