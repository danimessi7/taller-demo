import type { MessageAuthor, MessageType } from "@/generated/prisma/enums";
import { getPrisma, runtime } from "./runtime";
import { emit, ensureLead } from "./crm";
import { getWhatsApp } from "./whatsapp/client";

/**
 * Núcleo de la bandeja: entrada y salida de mensajes.
 * Lo usan el gestor de WhatsApp, las pantallas y el asistente de IA.
 */

export type InboundMessage = {
  waMessageId: string;
  jid: string; // a quién se responde
  phone: string | null; // E.164 sin "+"
  lid: string | null;
  pushName: string | null;
  type: MessageType;
  body: string;
  timestamp: Date;
  fromMe: boolean;
};

const MEDIA_LABEL: Record<MessageType, string> = {
  TEXTO: "",
  AUDIO: "Audio",
  IMAGEN: "Imagen",
  OTRO: "Mensaje no compatible",
};

export function preview(type: MessageType, body: string) {
  if (type === "TEXTO") return body.slice(0, 120);
  return `[${MEDIA_LABEL[type]}]${body ? " " + body.slice(0, 100) : ""}`;
}

async function findOrCreateContact(m: InboundMessage) {
  const prisma = getPrisma();
  let contact =
    (m.phone ? await prisma.contact.findUnique({ where: { phone: m.phone } }) : null) ??
    (m.lid ? await prisma.contact.findUnique({ where: { waLid: m.lid } }) : null);

  if (!contact) {
    contact = await prisma.contact.create({
      // El nombre de perfil de WhatsApp suele ser un apodo o una frase: no se usa como nombre.
      // Se guarda aparte y el nombre real lo rellena el equipo (o el asistente cuando el cliente lo diga).
      data: { phone: m.phone, waLid: m.lid, waName: (!m.fromMe && m.pushName) || null, source: "WHATSAPP" },
    });
    await ensureLead(contact.id);
    emit("contact", { id: contact.id });
    emit("lead", { contactId: contact.id });
    return contact;
  }
  // Completa lo que falte (el LID puede llegar más tarde que el número, o al revés)
  const data: { phone?: string; waLid?: string; waName?: string } = {};
  if (m.phone && !contact.phone) data.phone = m.phone;
  if (m.lid && !contact.waLid) data.waLid = m.lid;
  if (m.pushName && !m.fromMe && m.pushName !== contact.waName) data.waName = m.pushName;
  if (Object.keys(data).length) {
    try {
      contact = await prisma.contact.update({ where: { id: contact.id }, data });
    } catch {
      // Otro contacto ya tiene ese número o LID: no se fusionan automáticamente
    }
  }
  return contact;
}

/** Guarda un mensaje recibido (o enviado desde el móvil del taller). Devuelve null si ya existía. */
export async function handleInbound(m: InboundMessage) {
  const prisma = getPrisma();
  if (await prisma.message.findUnique({ where: { waMessageId: m.waMessageId }, select: { id: true } })) return null;

  const contact = await findOrCreateContact(m);
  const existing = await prisma.conversation.findUnique({ where: { contactId: contact.id } });
  const needsReview = !m.fromMe && (m.type === "AUDIO" || m.type === "IMAGEN" || m.type === "OTRO");

  const conversation = existing
    ? await prisma.conversation.update({
        where: { id: existing.id },
        data: {
          waJid: m.jid,
          lastMessageAt: m.timestamp,
          lastMessagePreview: preview(m.type, m.body),
          ...(m.fromMe
            ? // Un empleado escribió desde el móvil: cuenta como respuesta manual
              { aiEnabled: false, firstResponseAt: existing.firstResponseAt ?? m.timestamp }
            : {
                unreadCount: { increment: 1 },
                firstInboundAt: existing.firstInboundAt ?? m.timestamp,
                // Un mensaje nuevo reabre una conversación resuelta
                ...(existing.status === "RESUELTA" ? { status: "ABIERTA" as const, resolvedAt: null } : {}),
                ...(needsReview ? { needsAttention: true, attentionReason: `El cliente envió: ${MEDIA_LABEL[m.type].toLowerCase()}` } : {}),
              }),
        },
      })
    : await prisma.conversation.create({
        data: {
          contactId: contact.id,
          waJid: m.jid,
          lastMessageAt: m.timestamp,
          lastMessagePreview: preview(m.type, m.body),
          unreadCount: m.fromMe ? 0 : 1,
          firstInboundAt: m.fromMe ? null : m.timestamp,
          aiEnabled: !m.fromMe,
          needsAttention: needsReview,
          attentionReason: needsReview ? `El cliente envió: ${MEDIA_LABEL[m.type].toLowerCase()}` : null,
        },
      });

  const message = await prisma.message.create({
    data: {
      conversationId: conversation.id,
      waMessageId: m.waMessageId,
      direction: m.fromMe ? "SALIENTE" : "ENTRANTE",
      author: m.fromMe ? "EMPLEADO" : "CLIENTE",
      type: m.type,
      body: m.body,
      createdAt: m.timestamp,
    },
  });

  await prisma.lead.updateMany({ where: { contactId: contact.id }, data: { lastActivityAt: m.timestamp } });
  // Primer mensaje de un potencial nuevo: pasa a «En conversación» cuando alguien responde (ver recordOutbound)
  emit("message", { conversationId: conversation.id, messageId: message.id, direction: message.direction });
  emit("conversation", { id: conversation.id });

  // Gancho para el asistente de IA (fase 4)
  if (!m.fromMe) {
    const onInbound = runtime().services.onInbound as ((conversationId: string, m: InboundMessage) => void) | undefined;
    onInbound?.(conversation.id, m);
  }
  return { conversation, message, contact };
}

/** Registra un mensaje que el taller envía (IA, empleado o sistema). */
export async function recordOutbound(opts: {
  conversationId: string;
  author: MessageAuthor;
  authorUserId?: string | null;
  body: string;
  waMessageId: string | null;
  status?: "ENVIADO" | "ERROR";
}) {
  const prisma = getPrisma();
  const now = new Date();
  const conv = await prisma.conversation.findUniqueOrThrow({ where: { id: opts.conversationId } });
  const message = await prisma.message.create({
    data: {
      conversationId: conv.id,
      waMessageId: opts.waMessageId,
      direction: "SALIENTE",
      author: opts.author,
      authorUserId: opts.authorUserId ?? null,
      body: opts.body,
      status: opts.status ?? "ENVIADO",
      createdAt: now,
    },
  });
  await prisma.conversation.update({
    where: { id: conv.id },
    data: {
      lastMessageAt: now,
      lastMessagePreview: opts.body.slice(0, 120),
      firstResponseAt: conv.firstResponseAt ?? (opts.author === "SISTEMA" ? undefined : now),
    },
  });
  if (opts.author !== "SISTEMA") {
    await prisma.lead.updateMany({
      where: { contactId: conv.contactId, stage: "NUEVO" },
      data: { stage: "EN_CONVERSACION" },
    });
    await prisma.lead.updateMany({ where: { contactId: conv.contactId }, data: { lastActivityAt: now } });
    emit("lead", { contactId: conv.contactId });
  }
  emit("message", { conversationId: conv.id, messageId: message.id, direction: "SALIENTE" });
  emit("conversation", { id: conv.id });
  return message;
}

export type SendResult = { ok: true; messageId: string } | { ok: false; error: string };

/** Envía un texto por WhatsApp a una conversación y lo guarda. */
export async function sendToConversation(
  conversationId: string,
  body: string,
  author: MessageAuthor,
  authorUserId?: string | null,
): Promise<SendResult> {
  const prisma = getPrisma();
  const conv = await prisma.conversation.findUnique({ where: { id: conversationId }, include: { contact: true } });
  if (!conv) return { ok: false, error: "La conversación ya no existe" };
  const jid = conv.waJid ?? (conv.contact.phone ? `${conv.contact.phone}@s.whatsapp.net` : null);
  if (!jid) return { ok: false, error: "Este contacto no tiene número de WhatsApp" };
  const wa = getWhatsApp();
  if (!wa || wa.snapshot().status !== "CONECTADO") return { ok: false, error: "WhatsApp no está conectado" };
  try {
    const waId = await wa.sendText(jid, body);
    const message = await recordOutbound({ conversationId, author, authorUserId, body, waMessageId: waId });
    if (!conv.waJid) await prisma.conversation.update({ where: { id: conv.id }, data: { waJid: jid } });
    return { ok: true, messageId: message.id };
  } catch (err) {
    console.error("[whatsapp] Error al enviar:", err);
    return { ok: false, error: "No se pudo enviar el mensaje por WhatsApp" };
  }
}
