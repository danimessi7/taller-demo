"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { hashPassword } from "better-auth/crypto";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { createUserWithPassword } from "@/server/bootstrap";
import { type ActionResult, zodError } from "@/lib/actions";

const roleSchema = z.enum(["ADMIN", "EMPLEADO"]);

const createSchema = z.object({
  name: z.string().trim().min(2, "El nombre es demasiado corto").max(80),
  email: z.email("Escribe un correo válido").transform((v) => v.toLowerCase()),
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres").max(128),
  role: roleSchema,
});

export async function createUser(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  await requireAdmin();
  const parsed = createSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return zodError(parsed.error);
  const exists = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (exists) return { ok: false, error: "Ya hay un usuario con ese correo" };
  await createUserWithPassword(parsed.data);
  revalidatePath("/usuarios");
  return { ok: true, message: "Usuario creado" };
}

const updateSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(2, "El nombre es demasiado corto").max(80),
  role: roleSchema,
  password: z
    .string()
    .max(128)
    .refine((v) => v === "" || v.length >= 8, "La nueva contraseña debe tener al menos 8 caracteres"),
});

export async function updateUser(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = updateSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return zodError(parsed.error);
  const { id, name, role, password } = parsed.data;
  if (id === admin.id && role !== "ADMIN") {
    return { ok: false, error: "No puedes quitarte a ti mismo el rol de administrador" };
  }
  await prisma.user.update({ where: { id }, data: { name, role } });
  if (password) {
    const hash = await hashPassword(password);
    await prisma.account.updateMany({ where: { userId: id, providerId: "credential" }, data: { password: hash } });
    // Cierra sus sesiones abiertas para que entre con la nueva contraseña
    if (id !== admin.id) await prisma.session.deleteMany({ where: { userId: id } });
  }
  revalidatePath("/usuarios");
  return { ok: true, message: "Cambios guardados" };
}

export async function setUserActive(id: string, active: boolean): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (id === admin.id) return { ok: false, error: "No puedes desactivarte a ti mismo" };
  await prisma.user.update({ where: { id }, data: { active } });
  if (!active) {
    await prisma.session.deleteMany({ where: { userId: id } });
    // Sus conversaciones vuelven a «Sin asignar»
    await prisma.conversation.updateMany({ where: { assigneeId: id }, data: { assigneeId: null } });
  }
  revalidatePath("/usuarios");
  return { ok: true, message: active ? "Usuario activado" : "Usuario desactivado" };
}
