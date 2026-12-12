"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/session";
import { type ActionResult, zodError } from "@/lib/actions";
import { fromMadrid } from "@/lib/dates";
import { createAppointment, updateAppointment } from "@/server/crm";

const STATUS = z.enum(["PENDIENTE", "CONFIRMADA", "EN_TALLER", "LISTO_PARA_RECOGER", "ENTREGADO", "NO_PRESENTADO", "CANCELADA"]);

const schema = z.object({
  id: z.string().optional(),
  contactId: z.string().min(1, "Elige un contacto"),
  vehicleId: z.string().optional(),
  serviceId: z
    .string()
    .optional()
    .transform((v) => (v && v !== "none" ? Number(v) : null)),
  assigneeId: z
    .string()
    .optional()
    .transform((v) => (v && v !== "none" ? v : null)),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elige el día"),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Elige la hora"),
  durationMinutes: z.coerce.number().int().min(15, "La duración mínima es de 15 minutos").max(60 * 12),
  status: STATUS,
  notes: z.string().max(2000).optional(),
});

function revalidateAll(contactId?: string) {
  revalidatePath("/calendario");
  revalidatePath("/potenciales");
  revalidatePath("/panel");
  if (contactId) revalidatePath(`/contactos/${contactId}`);
}

export async function saveAppointment(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  await requireUser();
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return zodError(parsed.error);
  const d = parsed.data;
  const input = {
    contactId: d.contactId,
    vehicleId: d.vehicleId && d.vehicleId !== "none" ? d.vehicleId : null,
    serviceId: d.serviceId,
    assigneeId: d.assigneeId,
    startsAt: fromMadrid(d.day, d.time),
    durationMinutes: d.durationMinutes,
    status: d.status,
    notes: d.notes?.trim() || null,
  };
  const r = d.id ? await updateAppointment(d.id, input) : await createAppointment({ ...input, origin: "MANUAL" });
  if (!r.ok) return r;
  revalidateAll(d.contactId);
  const notice = "notice" in r && r.notice ? `. ${r.notice}` : "";
  return { ok: true, message: (d.id ? "Cita guardada" : "Cita creada") + notice };
}

export async function moveAppointment(id: string, startsAtIso: string): Promise<ActionResult> {
  await requireUser();
  const startsAt = new Date(startsAtIso);
  if (Number.isNaN(startsAt.getTime())) return { ok: false, error: "Fecha no válida" };
  const r = await updateAppointment(id, { startsAt });
  if (!r.ok) return r;
  revalidateAll();
  return { ok: true, message: "Cita movida" };
}

export async function setAppointmentStatus(id: string, status: string): Promise<ActionResult> {
  await requireUser();
  const parsed = STATUS.safeParse(status);
  if (!parsed.success) return { ok: false, error: "Estado no válido" };
  const r = await updateAppointment(id, { status: parsed.data });
  if (!r.ok) return r;
  revalidateAll();
  return { ok: true, message: r.notice ? `Estado actualizado. ${r.notice}` : "Estado actualizado" };
}
