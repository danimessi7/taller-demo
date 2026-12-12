import type { AppointmentOrigin, AppointmentStatus, LeadStage } from "@/generated/prisma/enums";
import { getBus, getPrisma } from "./runtime";
import { checkSlot } from "./scheduling";

/**
 * Lógica de negocio compartida por las pantallas y el asistente de IA.
 * Aquí no se comprueban permisos: eso lo hace quien llama.
 */

export function emit(event: string, payload: Record<string, unknown> = {}) {
  getBus().emit("event", { type: event, ...payload, at: Date.now() });
}

/** Etapas que una cita nueva hace avanzar a «Cita agendada». */
const BEFORE_APPOINTMENT: LeadStage[] = ["NUEVO", "EN_CONVERSACION", "PRESUPUESTO_ENVIADO", "PERDIDO"];

export async function ensureLead(contactId: string, data: { stage?: LeadStage; serviceInterest?: string | null } = {}) {
  const prisma = getPrisma();
  const existing = await prisma.lead.findUnique({ where: { contactId } });
  if (existing) return existing;
  const last = await prisma.lead.aggregate({ _max: { position: true }, where: { stage: data.stage ?? "NUEVO" } });
  return prisma.lead.create({
    data: {
      contactId,
      stage: data.stage ?? "NUEVO",
      serviceInterest: data.serviceInterest ?? null,
      position: (last._max.position ?? 0) + 1,
    },
  });
}

export async function touchLead(contactId: string) {
  await getPrisma().lead.updateMany({ where: { contactId }, data: { lastActivityAt: new Date() } });
}

export type AppointmentInput = {
  contactId: string;
  vehicleId?: string | null;
  serviceId?: number | null;
  assigneeId?: string | null;
  startsAt: Date;
  durationMinutes: number;
  status?: AppointmentStatus;
  origin?: AppointmentOrigin;
  notes?: string | null;
};

export type AppointmentResult = { ok: true; id: string; notice?: string | null } | { ok: false; error: string };

const BLOCKING: AppointmentStatus[] = ["PENDIENTE", "CONFIRMADA", "EN_TALLER"];

export async function createAppointment(input: AppointmentInput): Promise<AppointmentResult> {
  const prisma = getPrisma();
  const status = input.status ?? "PENDIENTE";
  if (BLOCKING.includes(status)) {
    const problem = await checkSlot(input.startsAt, input.durationMinutes);
    if (problem) return { ok: false, error: problem };
  }
  const service = input.serviceId
    ? await prisma.service.findUnique({ where: { id: input.serviceId }, select: { name: true } })
    : null;
  const appt = await prisma.appointment.create({
    data: {
      contactId: input.contactId,
      vehicleId: input.vehicleId || null,
      serviceId: input.serviceId || null,
      assigneeId: input.assigneeId || null,
      startsAt: input.startsAt,
      durationMinutes: input.durationMinutes,
      status,
      origin: input.origin ?? "MANUAL",
      notes: input.notes || null,
    },
  });

  // El potencial pasa a «Cita agendada»
  const lead = await ensureLead(input.contactId, { serviceInterest: service?.name });
  if (BEFORE_APPOINTMENT.includes(lead.stage)) {
    await prisma.lead.update({
      where: { id: lead.id },
      data: { stage: "CITA_AGENDADA", lastActivityAt: new Date(), serviceInterest: lead.serviceInterest ?? service?.name },
    });
  } else {
    await touchLead(input.contactId);
  }
  emit("appointment", { id: appt.id, contactId: input.contactId });
  emit("lead", { contactId: input.contactId });
  return { ok: true, id: appt.id };
}

export async function updateAppointment(id: string, input: Partial<AppointmentInput>): Promise<AppointmentResult> {
  const prisma = getPrisma();
  const current = await prisma.appointment.findUnique({ where: { id } });
  if (!current) return { ok: false, error: "La cita ya no existe" };
  const startsAt = input.startsAt ?? current.startsAt;
  const duration = input.durationMinutes ?? current.durationMinutes;
  const status = input.status ?? current.status;
  const timeChanged = startsAt.getTime() !== current.startsAt.getTime() || duration !== current.durationMinutes;
  const reactivated = !BLOCKING.includes(current.status) && BLOCKING.includes(status);
  if (BLOCKING.includes(status) && (timeChanged || reactivated)) {
    const problem = await checkSlot(startsAt, duration, { excludeId: id });
    if (problem) return { ok: false, error: problem };
  }
  await prisma.appointment.update({
    where: { id },
    data: {
      contactId: input.contactId ?? undefined,
      vehicleId: input.vehicleId === undefined ? undefined : input.vehicleId || null,
      serviceId: input.serviceId === undefined ? undefined : input.serviceId || null,
      assigneeId: input.assigneeId === undefined ? undefined : input.assigneeId || null,
      startsAt,
      durationMinutes: duration,
      status,
      notes: input.notes === undefined ? undefined : input.notes || null,
      // Si se mueve, el recordatorio se vuelve a enviar
      reminderSentAt: timeChanged ? null : undefined,
    },
  });
  if (status === "ENTREGADO" && current.status !== "ENTREGADO") {
    await prisma.lead.updateMany({
      where: { contactId: current.contactId, stage: "CITA_AGENDADA" },
      data: { stage: "GANADO", lastActivityAt: new Date() },
    });
  } else {
    await touchLead(current.contactId);
  }
  emit("appointment", { id, contactId: current.contactId });
  // Aviso automático de «Listo para recoger» (si está activado)
  let notice: string | null = null;
  if (status === "LISTO_PARA_RECOGER" && current.status !== "LISTO_PARA_RECOGER") {
    const { sendReadyNotice } = await import("./notices");
    notice = await sendReadyNotice(id).catch(() => "No se pudo avisar al cliente por WhatsApp");
  }
  return { ok: true, id, notice };
}
