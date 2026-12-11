"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin, requireUser } from "@/lib/session";
import { type ActionResult, zodError } from "@/lib/actions";
import { normalizePhone, normalizePlate, serializeTags } from "@/lib/format";
import { emit, ensureLead } from "@/server/crm";

const contactSchema = z.object({
  name: z.string().trim().min(2, "Escribe el nombre").max(120),
  phone: z
    .string()
    .trim()
    .transform((v) => (v ? normalizePhone(v) : ""))
    .refine((v) => v === "" || /^\d{8,15}$/.test(v), "El teléfono no es válido"),
  email: z.union([z.literal(""), z.email("Escribe un correo válido")]),
  tags: z.string().max(300).default(""),
  notes: z.string().max(4000).default(""),
});

function readContact(form: FormData) {
  return contactSchema.safeParse({
    name: form.get("name") ?? "",
    phone: form.get("phone") ?? "",
    email: (form.get("email") as string | null)?.trim() ?? "",
    tags: form.get("tags") ?? "",
    notes: form.get("notes") ?? "",
  });
}

async function phoneTaken(phone: string, exceptId?: string) {
  if (!phone) return false;
  const other = await prisma.contact.findUnique({ where: { phone } });
  return Boolean(other && other.id !== exceptId);
}

export async function createContact(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  await requireUser();
  const parsed = readContact(form);
  if (!parsed.success) return zodError(parsed.error);
  const d = parsed.data;
  if (await phoneTaken(d.phone)) return { ok: false, error: "Ya hay un contacto con ese teléfono" };

  const plate = normalizePlate(String(form.get("plate") ?? ""));
  if (plate && (await prisma.vehicle.findUnique({ where: { plate } }))) {
    return { ok: false, error: "Esa matrícula ya está registrada en otro contacto" };
  }
  const contact = await prisma.contact.create({
    data: {
      name: d.name,
      phone: d.phone || null,
      email: d.email || null,
      tags: serializeTags(d.tags.split(",")),
      notes: d.notes || null,
      source: "MANUAL",
      vehicles: plate
        ? {
            create: {
              plate,
              make: String(form.get("make") ?? "").trim() || null,
              model: String(form.get("model") ?? "").trim() || null,
            },
          }
        : undefined,
    },
  });
  await ensureLead(contact.id);
  emit("contact", { id: contact.id });
  revalidatePath("/contactos");
  redirect(`/contactos/${contact.id}`);
}

export async function updateContact(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  await requireUser();
  const id = String(form.get("id") ?? "");
  const parsed = readContact(form);
  if (!parsed.success) return zodError(parsed.error);
  const d = parsed.data;
  if (await phoneTaken(d.phone, id)) return { ok: false, error: "Ya hay otro contacto con ese teléfono" };
  await prisma.contact.update({
    where: { id },
    data: {
      name: d.name,
      phone: d.phone || null,
      email: d.email || null,
      tags: serializeTags(d.tags.split(",")),
      notes: d.notes || null,
    },
  });
  emit("contact", { id });
  revalidatePath(`/contactos/${id}`);
  revalidatePath("/contactos");
  return { ok: true, message: "Contacto guardado" };
}

export async function deleteContact(id: string): Promise<ActionResult> {
  await requireAdmin();
  await prisma.contact.delete({ where: { id } });
  emit("contact", { id, deleted: true });
  revalidatePath("/contactos");
  redirect("/contactos");
}

const vehicleSchema = z.object({
  id: z.string().optional(),
  contactId: z.string().min(1),
  plate: z
    .string()
    .transform(normalizePlate)
    .refine((v) => v.length >= 4 && v.length <= 12, "La matrícula no es válida"),
  make: z.string().trim().max(60),
  model: z.string().trim().max(60),
  year: z
    .string()
    .trim()
    .transform((v) => (v ? Number(v) : null))
    .refine((v) => v === null || (Number.isInteger(v) && v >= 1950 && v <= new Date().getFullYear() + 1), "El año no es válido"),
  mileage: z
    .string()
    .trim()
    .transform((v) => (v ? Number(v.replace(/\D/g, "")) : null))
    .refine((v) => v === null || (Number.isInteger(v) && v >= 0 && v < 3_000_000), "Los kilómetros no son válidos"),
});

export async function saveVehicle(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  await requireUser();
  const parsed = vehicleSchema.safeParse({
    id: form.get("id") || undefined,
    contactId: form.get("contactId"),
    plate: form.get("plate") ?? "",
    make: form.get("make") ?? "",
    model: form.get("model") ?? "",
    year: form.get("year") ?? "",
    mileage: form.get("mileage") ?? "",
  });
  if (!parsed.success) return zodError(parsed.error);
  const { id, contactId, ...v } = parsed.data;
  const other = await prisma.vehicle.findUnique({ where: { plate: v.plate } });
  if (other && other.id !== id) return { ok: false, error: "Esa matrícula ya está registrada" };
  const data = { plate: v.plate, make: v.make || null, model: v.model || null, year: v.year, mileage: v.mileage };
  if (id) await prisma.vehicle.update({ where: { id }, data });
  else await prisma.vehicle.create({ data: { ...data, contactId } });
  revalidatePath(`/contactos/${contactId}`);
  return { ok: true, message: id ? "Vehículo guardado" : "Vehículo añadido" };
}

export async function deleteVehicle(id: string): Promise<ActionResult> {
  await requireUser();
  const v = await prisma.vehicle.delete({ where: { id } });
  revalidatePath(`/contactos/${v.contactId}`);
  return { ok: true, message: "Vehículo eliminado" };
}
