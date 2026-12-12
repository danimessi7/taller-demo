import { addDays } from "date-fns";
import { getPrisma, runtime } from "./runtime";
import { emit } from "./crm";
import { sendToConversation } from "./inbox";
import { getWhatsApp } from "./whatsapp/client";
import { aiLog } from "./ai/engine";
import { dayKey, fmt, fromMadrid, madrid } from "@/lib/dates";
import { formatPlate } from "@/lib/format";

/**
 * Avisos automáticos por WhatsApp:
 * - «Listo para recoger», al pasar una cita a ese estado.
 * - Recordatorio el día anterior a la cita (de 10:00 a 20:00, hora de Madrid).
 * Cada uno tiene su interruptor y su plantilla en Asistente de IA › Avisos.
 * Si el modo prueba tiene números, solo se avisa a esos.
 */

export const TEMPLATE_VARS = ["{nombre}", "{vehiculo}", "{matricula}", "{fecha}", "{hora}", "{servicio}", "{taller}"];

type ApptFull = NonNullable<Awaited<ReturnType<typeof loadAppointment>>>;

function loadAppointment(id: string) {
  return getPrisma().appointment.findUnique({
    where: { id },
    include: { contact: { include: { conversation: true } }, vehicle: true, service: true },
  });
}

export function renderTemplate(template: string, a: ApptFull, business: string) {
  const vehicle = a.vehicle ? [a.vehicle.make, a.vehicle.model].filter(Boolean).join(" ") || formatPlate(a.vehicle.plate) : "coche";
  const values: Record<string, string> = {
    "{nombre}": a.contact.name?.split(" ")[0] ?? "",
    "{vehiculo}": vehicle,
    "{matricula}": a.vehicle ? formatPlate(a.vehicle.plate) : "",
    "{fecha}": fmt(a.startsAt, "EEEE d 'de' MMMM"),
    "{hora}": fmt(a.startsAt, "HH:mm"),
    "{servicio}": a.service?.name.toLowerCase() ?? "la revisión",
    "{taller}": business,
  };
  return template
    .replace(/\{[a-z]+\}/g, (k) => values[k] ?? k)
    .replace(/¡Hola !/g, "¡Hola!")
    .replace(/Hola ,/g, "Hola,")
    .replace(/ {2,}/g, " ")
    .trim();
}

async function allowed(phone: string | null) {
  if (!phone) return false;
  const s = await getPrisma().aiSettings.findUnique({ where: { id: 1 }, select: { testNumbers: true } });
  const list = (s?.testNumbers ?? "").split(",").filter(Boolean);
  return list.length === 0 || list.includes(phone);
}

/** Conversación del contacto (la crea si aún no ha escrito nunca). */
async function conversationFor(a: ApptFull) {
  if (a.contact.conversation) return a.contact.conversation.id;
  const c = await getPrisma().conversation.create({
    data: { contactId: a.contactId, waJid: `${a.contact.phone}@s.whatsapp.net`, aiEnabled: true },
  });
  emit("conversation", { id: c.id });
  return c.id;
}

async function send(a: ApptFull, text: string, kind: string) {
  const conversationId = await conversationFor(a);
  const r = await sendToConversation(conversationId, text, "SISTEMA");
  await aiLog(r.ok ? "INFO" : "ERROR", kind, r.ok ? `Aviso enviado: ${text.slice(0, 120)}` : `No se pudo enviar el aviso: ${r.error}`, { conversationId });
  return r.ok;
}

function whatsappReady() {
  const wa = getWhatsApp();
  return Boolean(wa && wa.snapshot().status === "CONECTADO");
}

/** Aviso de «Listo para recoger». Devuelve un texto para el equipo o null si no se envía. */
export async function sendReadyNotice(appointmentId: string): Promise<string | null> {
  const prisma = getPrisma();
  const [settings, business, a] = await Promise.all([
    prisma.aiSettings.findUniqueOrThrow({ where: { id: 1 } }),
    prisma.business.findUnique({ where: { id: 1 }, select: { name: true } }),
    loadAppointment(appointmentId),
  ]);
  if (!settings.readyNoticeEnabled || !settings.readyNoticeTemplate.trim()) return null;
  if (!a || a.status !== "LISTO_PARA_RECOGER" || a.readyNoticeSentAt) return null;
  if (!(await allowed(a.contact.phone))) return null;
  if (!whatsappReady()) return "No se avisó al cliente: WhatsApp no está conectado";
  // Se marca antes de enviar para no repetirlo si se cambia el estado dos veces seguidas
  const claimed = await prisma.appointment.updateMany({ where: { id: a.id, readyNoticeSentAt: null }, data: { readyNoticeSentAt: new Date() } });
  if (claimed.count === 0) return null;
  const ok = await send(a, renderTemplate(settings.readyNoticeTemplate, a, business?.name ?? ""), "aviso_listo");
  if (!ok) await prisma.appointment.update({ where: { id: a.id }, data: { readyNoticeSentAt: null } });
  return ok ? "Se ha avisado al cliente por WhatsApp" : "No se pudo avisar al cliente por WhatsApp";
}

/** Recordatorios de las citas de mañana. Se llama cada pocos minutos. */
export async function runReminders(now = new Date()) {
  const prisma = getPrisma();
  const settings = await prisma.aiSettings.findUniqueOrThrow({ where: { id: 1 } });
  if (!settings.reminderEnabled || !settings.reminderTemplate.trim()) return 0;
  const hour = madrid(now).getHours();
  if (hour < 10 || hour >= 20) return 0;
  if (!whatsappReady()) return 0;
  const tomorrow = dayKey(addDays(now, 1));
  const from = fromMadrid(tomorrow);
  const to = addDays(from, 1);
  const business = await prisma.business.findUnique({ where: { id: 1 }, select: { name: true } });
  const list = await prisma.appointment.findMany({
    where: { startsAt: { gte: from, lt: to }, status: { in: ["PENDIENTE", "CONFIRMADA"] }, reminderSentAt: null },
    select: { id: true },
    orderBy: { startsAt: "asc" },
  });
  let sent = 0;
  for (const { id } of list) {
    const a = await loadAppointment(id);
    if (!a || !(await allowed(a.contact.phone))) continue;
    const claimed = await prisma.appointment.updateMany({ where: { id, reminderSentAt: null }, data: { reminderSentAt: new Date() } });
    if (claimed.count === 0) continue;
    const ok = await send(a, renderTemplate(settings.reminderTemplate, a, business?.name ?? ""), "recordatorio");
    if (ok) sent++;
    else await prisma.appointment.update({ where: { id }, data: { reminderSentAt: null } });
    // Un poco de pausa entre mensajes para no parecer spam
    await new Promise((r) => setTimeout(r, 3000));
  }
  return sent;
}

export function startScheduler() {
  const rt = runtime();
  if (rt.services.scheduler) return;
  const tick = () => void runReminders().catch((err) => aiLog("ERROR", "recordatorio", `Fallo en los recordatorios: ${err instanceof Error ? err.message : err}`));
  rt.services.scheduler = setInterval(tick, 5 * 60_000);
  setTimeout(tick, 60_000);
}

export function stopScheduler() {
  const rt = runtime();
  if (rt.services.scheduler) clearInterval(rt.services.scheduler as NodeJS.Timeout);
  rt.services.scheduler = undefined;
}
