"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import type { ActionResult } from "@/lib/actions";
import { emit } from "@/server/crm";
import { sendToConversation } from "@/server/inbox";
import { getWhatsApp } from "@/server/whatsapp/client";

const text = z.string().trim().min(1, "Escribe un mensaje").max(4000, "El mensaje es demasiado largo");

async function conv(id: string) {
  return prisma.conversation.findUnique({ where: { id } });
}

export async function sendReply(conversationId: string, body: string): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = text.safeParse(body);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const c = await conv(conversationId);
  if (!c) return { ok: false, error: "La conversación ya no existe" };
  const r = await sendToConversation(conversationId, parsed.data, "EMPLEADO", user.id);
  if (!r.ok) return r;
  // Si una persona responde a mano, la IA se pausa en esta conversación
  await prisma.conversation.update({
    where: { id: conversationId },
    data: {
      aiEnabled: false,
      needsAttention: false,
      attentionReason: null,
      unreadCount: 0,
      assigneeId: c.assigneeId ?? user.id,
      status: "ABIERTA",
      resolvedAt: null,
    },
  });
  emit("conversation", { id: conversationId });
  return { ok: true };
}

export async function addNote(conversationId: string, body: string): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = text.safeParse(body);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await prisma.internalNote.create({ data: { conversationId, authorId: user.id, body: parsed.data } });
  emit("conversation", { id: conversationId, note: true });
  return { ok: true, message: "Nota guardada" };
}

export async function assignConversation(conversationId: string, userId: string | null): Promise<ActionResult> {
  const user = await requireUser();
  const c = await conv(conversationId);
  if (!c) return { ok: false, error: "La conversación ya no existe" };
  if (user.role !== "ADMIN") {
    // Un empleado solo puede asignársela a sí mismo o soltar la suya
    const allowed = userId === user.id || (userId === null && c.assigneeId === user.id);
    if (!allowed) return { ok: false, error: "Solo el administrador puede asignar a otra persona" };
  }
  if (userId) {
    const target = await prisma.user.findUnique({ where: { id: userId }, select: { active: true } });
    if (!target?.active) return { ok: false, error: "Ese usuario no está activo" };
  }
  await prisma.conversation.update({ where: { id: conversationId }, data: { assigneeId: userId } });
  emit("conversation", { id: conversationId, assigneeId: userId });
  return { ok: true, message: userId ? (userId === user.id ? "Te la has asignado" : "Conversación asignada") : "Sin asignar" };
}

export async function setConversationAi(conversationId: string, enabled: boolean): Promise<ActionResult> {
  await requireUser();
  await prisma.conversation.update({
    where: { id: conversationId },
    data: enabled ? { aiEnabled: true, needsAttention: false, attentionReason: null } : { aiEnabled: false },
  });
  emit("conversation", { id: conversationId });
  return { ok: true, message: enabled ? "IA activada en esta conversación" : "IA pausada en esta conversación" };
}

export async function setConversationResolved(conversationId: string, resolved: boolean): Promise<ActionResult> {
  await requireUser();
  await prisma.conversation.update({
    where: { id: conversationId },
    data: resolved
      ? { status: "RESUELTA", resolvedAt: new Date(), needsAttention: false, attentionReason: null, unreadCount: 0 }
      : { status: "ABIERTA", resolvedAt: null },
  });
  emit("conversation", { id: conversationId });
  return { ok: true, message: resolved ? "Conversación resuelta" : "Conversación reabierta" };
}

export async function clearAttention(conversationId: string): Promise<ActionResult> {
  await requireUser();
  await prisma.conversation.update({ where: { id: conversationId }, data: { needsAttention: false, attentionReason: null } });
  emit("conversation", { id: conversationId });
  return { ok: true, message: "Marcada como atendida" };
}

export async function markConversationRead(conversationId: string): Promise<void> {
  await requireUser();
  const c = await conv(conversationId);
  if (!c || c.unreadCount === 0) return;
  const unread = await prisma.message.findMany({
    where: { conversationId, direction: "ENTRANTE", waMessageId: { not: null } },
    orderBy: { createdAt: "desc" },
    take: c.unreadCount,
    select: { waMessageId: true },
  });
  await prisma.conversation.update({ where: { id: conversationId }, data: { unreadCount: 0 } });
  if (c.waJid) await getWhatsApp()?.markRead(c.waJid, unread.map((m) => m.waMessageId!));
  emit("conversation", { id: conversationId, read: true });
}
