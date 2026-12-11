"use server";

import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { type ActionResult, zodError } from "@/lib/actions";

const UPLOADS = path.join(process.cwd(), "data", "uploads");
const LOGO_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
};

const schema = z.object({
  name: z.string().trim().min(2, "Escribe el nombre del taller").max(100),
  address: z.string().trim().max(200),
  phone: z.string().trim().max(30),
  email: z.union([z.literal(""), z.email("Escribe un correo válido")]),
});

export async function saveBusiness(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  await requireAdmin();
  const parsed = schema.safeParse({
    name: form.get("name"),
    address: form.get("address") ?? "",
    phone: form.get("phone") ?? "",
    email: form.get("email") ?? "",
  });
  if (!parsed.success) return zodError(parsed.error);

  const current = await prisma.business.findUnique({ where: { id: 1 } });
  let logoPath = current?.logoPath ?? null;

  const logo = form.get("logo");
  if (logo instanceof File && logo.size > 0) {
    const ext = LOGO_TYPES[logo.type];
    if (!ext) return { ok: false, error: "El logotipo debe ser PNG, JPG, WEBP o SVG" };
    if (logo.size > 900 * 1024) return { ok: false, error: "El logotipo no puede pasar de 900 KB" };
    await mkdir(UPLOADS, { recursive: true });
    const file = `logo.${ext}`;
    if (logoPath && logoPath !== file) await unlink(path.join(UPLOADS, logoPath)).catch(() => {});
    await writeFile(path.join(UPLOADS, file), Buffer.from(await logo.arrayBuffer()));
    logoPath = file;
  } else if (form.get("removeLogo") === "1" && logoPath) {
    await unlink(path.join(UPLOADS, logoPath)).catch(() => {});
    logoPath = null;
  }

  const d = parsed.data;
  await prisma.business.update({
    where: { id: 1 },
    data: { name: d.name, address: d.address || null, phone: d.phone || null, email: d.email || null, logoPath },
  });
  revalidatePath("/", "layout");
  return { ok: true, message: "Datos del taller guardados" };
}
