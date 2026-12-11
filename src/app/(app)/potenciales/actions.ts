"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { type ActionResult, zodError } from "@/lib/actions";
import { emit, ensureLead } from "@/server/crm";

const STAGE = z.enum(["NUEVO", "EN_CONVERSACION", "PRESUPUESTO_ENVIADO", "CITA_AGENDADA", "GANADO", "PERDIDO"]);

/** Mueve un potencial a una etapa y lo coloca en `index` dentro de la columna. */
export async function moveLead(id: string, stage: string, index: number): Promise<ActionResult> {
  await requireUser();
  const s = STAGE.safeParse(stage);
  if (!s.success) return { ok: false, error: "Etapa no válida" };
  const lead = await prisma.lead.findUnique({ where: { id } });
  if (!lead) return { ok: false, error: "El potencial ya no existe" };

  const column = await prisma.lead.findMany({
    where: { stage: s.data, id: { not: id } },
    orderBy: [{ position: "asc" }, { lastActivityAt: "desc" }],
    select: { id: true },
  });
  const ids = column.map((c) => c.id);
  ids.splice(Math.max(0, Math.min(index, ids.length)), 0, id);
  await prisma.$transaction(
    ids.map((leadId, position) =>
      prisma.lead.update({
        where: { id: leadId },
        data: leadId === id ? { position, stage: s.data, lastActivityAt: new Date() } : { position },
      }),
    ),
  );
  emit("lead", { id });
  revalidatePath("/potenciales");
  return { ok: true };
}

const editSchema = z.object({
  id: z.string().optional(),
  contactId: z.string().optional(),
  stage: STAGE,
  serviceInterest: z.string().trim().max(120),
  estimatedValue: z
    .string()
    .trim()
    .transform((v) => (v ? Number(v.replace(",", ".")) : null))
    .refine((v) => v === null || (Number.isFinite(v) && v >= 0 && v < 1_000_000), "El valor no es válido"),
  ownerId: z.string().transform((v) => (v && v !== "none" ? v : null)),
});

export async function saveLead(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  await requireUser();
  const parsed = editSchema.safeParse({
    id: form.get("id") || undefined,
    contactId: form.get("contactId") || undefined,
    stage: form.get("stage"),
    serviceInterest: form.get("serviceInterest") ?? "",
    estimatedValue: form.get("estimatedValue") ?? "",
    ownerId: form.get("ownerId") ?? "none",
  });
  if (!parsed.success) return zodError(parsed.error);
  const { id, contactId, ...d } = parsed.data;
  const data = {
    stage: d.stage,
    serviceInterest: d.serviceInterest || null,
    estimatedValue: d.estimatedValue,
    ownerId: d.ownerId,
    lastActivityAt: new Date(),
  };
  let leadId = id;
  if (!leadId) {
    if (!contactId) return { ok: false, error: "Elige un contacto" };
    const lead = await ensureLead(contactId);
    leadId = lead.id;
  }
  const lead = await prisma.lead.update({ where: { id: leadId }, data });
  emit("lead", { id: leadId });
  revalidatePath("/potenciales");
  revalidatePath(`/contactos/${lead.contactId}`);
  return { ok: true, message: "Potencial guardado" };
}

export async function setLeadStage(contactId: string, stage: string): Promise<ActionResult> {
  await requireUser();
  const s = STAGE.safeParse(stage);
  if (!s.success) return { ok: false, error: "Etapa no válida" };
  const lead = await ensureLead(contactId);
  await prisma.lead.update({ where: { id: lead.id }, data: { stage: s.data, lastActivityAt: new Date() } });
  emit("lead", { id: lead.id });
  revalidatePath("/potenciales");
  revalidatePath(`/contactos/${contactId}`);
  return { ok: true, message: "Etapa actualizada" };
}
