"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { type ActionResult, zodError } from "@/lib/actions";
import { normalizePhone } from "@/lib/format";
import { listModels, recommendedModel, hasApiKey, type ModelInfo } from "@/server/ai/openrouter";
import { generateReply, type ToolTrace } from "@/server/ai/engine";

const done = (message: string): ActionResult => {
  revalidatePath("/asistente");
  return { ok: true, message };
};
const str = (form: FormData, k: string) => String(form.get(k) ?? "");

/* ---------- Ajustes del asistente (por secciones) ---------- */

const modelSchema = z.object({
  enabled: z.boolean(),
  model: z.string().trim().max(120),
  temperature: z.coerce.number().min(0, "La temperatura va de 0 a 1,5").max(1.5, "La temperatura va de 0 a 1,5"),
  replyDelaySeconds: z.coerce.number().int().min(0, "La espera va de 0 a 60 segundos").max(60, "La espera va de 0 a 60 segundos"),
  testNumbers: z.string().max(500),
});

export async function saveModelSettings(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  await requireAdmin();
  const parsed = modelSchema.safeParse({
    enabled: form.get("enabled") === "on",
    model: str(form, "model"),
    temperature: str(form, "temperature").replace(",", "."),
    replyDelaySeconds: str(form, "replyDelaySeconds"),
    testNumbers: str(form, "testNumbers"),
  });
  if (!parsed.success) return zodError(parsed.error);
  const d = parsed.data;
  if (d.enabled && !d.model) return { ok: false, error: "Elige un modelo antes de activar el asistente" };
  if (d.enabled && !hasApiKey()) return { ok: false, error: "Falta OPENROUTER_API_KEY en el archivo .env (y reiniciar el servidor)" };
  const numbers = d.testNumbers
    .split(/[,;\n]/)
    .map((n) => n.trim())
    .filter(Boolean)
    .map((n) => normalizePhone(n));
  if (numbers.some((n) => n.length < 9)) return { ok: false, error: "Algún número de prueba no es válido" };
  await prisma.aiSettings.update({
    where: { id: 1 },
    data: { enabled: d.enabled, model: d.model || null, temperature: d.temperature, replyDelaySeconds: d.replyDelaySeconds, testNumbers: numbers.join(",") },
  });
  return done(d.enabled ? "Asistente activado" : "Ajustes guardados. El asistente está apagado");
}

const textsSchema = z.object({
  assistantName: z.string().trim().min(2, "Ponle un nombre al asistente").max(40).optional(),
  tone: z.string().trim().max(300).optional(),
  systemPrompt: z.string().max(8000).optional(),
  instructions: z.string().max(12000).optional(),
  outOfHoursMessage: z.string().max(1000).optional(),
  knowledge: z.string().max(20000).optional(),
});

/** Guarda solo los campos de texto que vengan en el formulario. */
export async function saveAiTexts(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  await requireAdmin();
  const raw: Record<string, string> = {};
  for (const k of Object.keys(textsSchema.shape)) if (form.has(k)) raw[k] = str(form, k);
  const parsed = textsSchema.safeParse(raw);
  if (!parsed.success) return zodError(parsed.error);
  await prisma.aiSettings.update({ where: { id: 1 }, data: parsed.data });
  return done("Guardado");
}

export async function getModels(force = false): Promise<{ models: ModelInfo[]; recommended: string | null; error?: string }> {
  await requireAdmin();
  try {
    const models = await listModels(force);
    return { models, recommended: recommendedModel(models) };
  } catch (err) {
    return { models: [], recommended: null, error: err instanceof Error ? err.message : "No se pudo cargar la lista de modelos" };
  }
}

/* ---------- Chat de prueba ---------- */

const chatSchema = z
  .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) }))
  .min(1)
  .max(40);

export async function testChat(
  history: { role: "user" | "assistant"; content: string }[],
): Promise<{ ok: true; reply: string; tools: ToolTrace[]; durationMs: number; handedOver?: { reason: string; urgent: boolean } } | { ok: false; error: string }> {
  await requireAdmin();
  const parsed = chatSchema.safeParse(history);
  if (!parsed.success) return { ok: false, error: "Conversación no válida" };
  if (!hasApiKey()) return { ok: false, error: "Falta OPENROUTER_API_KEY en el archivo .env (y reiniciar el servidor)" };
  try {
    const r = await generateReply({ contactId: null, conversationId: null, history: parsed.data.slice(-20), test: true });
    return { ok: true, reply: r.text, tools: r.tools, durationMs: r.durationMs, handedOver: r.handedOver };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/* ---------- Registro ---------- */

export async function clearAiLog(): Promise<ActionResult> {
  await requireAdmin();
  await prisma.aiLog.deleteMany({});
  return done("Registro vaciado");
}

/* ---------- Servicios ---------- */

const serviceSchema = z.object({
  name: z.string().trim().min(2, "Escribe el nombre del servicio").max(80),
  description: z.string().trim().max(400),
  durationMinutes: z.coerce.number().int().min(15, "La duración mínima es de 15 minutos").max(600, "La duración máxima es de 10 horas"),
  priceFrom: z.union([z.literal(""), z.coerce.number().min(0, "El precio no puede ser negativo").max(100000)]),
  requiresAssessment: z.boolean(),
  active: z.boolean(),
});

export async function saveService(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  await requireAdmin();
  const parsed = serviceSchema.safeParse({
    name: str(form, "name"),
    description: str(form, "description"),
    durationMinutes: str(form, "durationMinutes"),
    priceFrom: str(form, "priceFrom").replace(",", ".").trim(),
    requiresAssessment: form.get("requiresAssessment") === "on",
    active: form.get("active") === "on",
  });
  if (!parsed.success) return zodError(parsed.error);
  const d = parsed.data;
  const data = {
    name: d.name,
    description: d.description || null,
    durationMinutes: d.durationMinutes,
    priceFrom: d.priceFrom === "" ? null : d.priceFrom,
    requiresAssessment: d.requiresAssessment,
    active: d.active,
  };
  const id = Number(form.get("id") || 0);
  if (id) await prisma.service.update({ where: { id }, data });
  else {
    const last = await prisma.service.aggregate({ _max: { sortOrder: true } });
    await prisma.service.create({ data: { ...data, sortOrder: (last._max.sortOrder ?? 0) + 1 } });
  }
  return done(id ? "Servicio guardado" : "Servicio creado");
}

export async function deleteService(id: number): Promise<ActionResult> {
  await requireAdmin();
  // Las citas antiguas conservan la cita sin servicio (onDelete: SetNull)
  await prisma.service.delete({ where: { id } });
  return done("Servicio eliminado");
}

/* ---------- Horario, festivos y capacidad ---------- */

const hhmm = z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora no válida")]);

export async function saveHours(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  await requireAdmin();
  const capacity = z.coerce.number().int().min(1, "Mínimo 1 cita a la vez").max(20).safeParse(str(form, "capacity"));
  if (!capacity.success) return zodError(capacity.error);
  const rows = [];
  for (let wd = 1; wd <= 7; wd++) {
    const t = (k: string) => hhmm.safeParse(str(form, `${k}-${wd}`));
    const fields = ["open", "close", "open2", "close2"].map(t);
    const bad = fields.find((f) => !f.success);
    if (bad && !bad.success) return zodError(bad.error);
    const [open, close, open2, close2] = fields.map((f) => (f.success ? f.data : ""));
    const isOpen = form.get(`isOpen-${wd}`) === "on";
    if (isOpen) {
      if (!open || !close) return { ok: false, error: "Cada día abierto necesita hora de apertura y de cierre" };
      if (open >= close) return { ok: false, error: "La hora de cierre debe ser posterior a la de apertura" };
      if ((open2 && !close2) || (!open2 && close2)) return { ok: false, error: "El segundo tramo necesita apertura y cierre" };
      if (open2 && (open2 <= close || open2 >= close2)) return { ok: false, error: "El segundo tramo debe ir después del primero" };
    }
    rows.push({ weekday: wd, isOpen, openTime: open || null, closeTime: close || null, openTime2: open2 || null, closeTime2: close2 || null });
  }
  await prisma.$transaction([
    ...rows.map((r) => prisma.businessHours.upsert({ where: { weekday: r.weekday }, create: r, update: r })),
    prisma.aiSettings.update({ where: { id: 1 }, data: { simultaneousCapacity: capacity.data } }),
  ]);
  revalidatePath("/calendario");
  return done("Horario guardado");
}

const holidaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elige una fecha"),
  description: z.string().trim().min(2, "Escribe qué festivo es").max(80),
});

export async function addHoliday(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  await requireAdmin();
  const parsed = holidaySchema.safeParse({ date: str(form, "date"), description: str(form, "description") });
  if (!parsed.success) return zodError(parsed.error);
  await prisma.holiday.upsert({ where: { date: parsed.data.date }, create: parsed.data, update: { description: parsed.data.description } });
  revalidatePath("/calendario");
  return done("Festivo añadido");
}

export async function deleteHoliday(id: number): Promise<ActionResult> {
  await requireAdmin();
  await prisma.holiday.delete({ where: { id } });
  revalidatePath("/calendario");
  return done("Festivo quitado");
}

/* ---------- Preguntas frecuentes ---------- */

const faqSchema = z.object({
  question: z.string().trim().min(3, "Escribe la pregunta").max(300),
  answer: z.string().trim().min(2, "Escribe la respuesta").max(2000),
});

export async function saveFaq(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  await requireAdmin();
  const parsed = faqSchema.safeParse({ question: str(form, "question"), answer: str(form, "answer") });
  if (!parsed.success) return zodError(parsed.error);
  const id = Number(form.get("id") || 0);
  if (id) await prisma.faq.update({ where: { id }, data: parsed.data });
  else {
    const last = await prisma.faq.aggregate({ _max: { sortOrder: true } });
    await prisma.faq.create({ data: { ...parsed.data, sortOrder: (last._max.sortOrder ?? 0) + 1 } });
  }
  return done(id ? "Pregunta guardada" : "Pregunta añadida");
}

export async function deleteFaq(id: number): Promise<ActionResult> {
  await requireAdmin();
  await prisma.faq.delete({ where: { id } });
  return done("Pregunta eliminada");
}

/* ---------- Avisos automáticos ---------- */

const noticesSchema = z.object({
  readyNoticeEnabled: z.boolean(),
  readyNoticeTemplate: z.string().trim().max(1000),
  reminderEnabled: z.boolean(),
  reminderTemplate: z.string().trim().max(1000),
});

export async function saveNotices(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  await requireAdmin();
  const parsed = noticesSchema.safeParse({
    readyNoticeEnabled: form.get("readyNoticeEnabled") === "on",
    readyNoticeTemplate: str(form, "readyNoticeTemplate"),
    reminderEnabled: form.get("reminderEnabled") === "on",
    reminderTemplate: str(form, "reminderTemplate"),
  });
  if (!parsed.success) return zodError(parsed.error);
  const d = parsed.data;
  if (d.readyNoticeEnabled && !d.readyNoticeTemplate) return { ok: false, error: "Escribe el mensaje de «Listo para recoger»" };
  if (d.reminderEnabled && !d.reminderTemplate) return { ok: false, error: "Escribe el mensaje del recordatorio" };
  await prisma.aiSettings.update({ where: { id: 1 }, data: d });
  return done("Avisos guardados");
}
