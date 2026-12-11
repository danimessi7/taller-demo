import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { getPrisma, runtime } from "./runtime";

/**
 * Se ejecuta una sola vez al arrancar el proceso (desde server.ts).
 * Crea el primer administrador y las filas únicas de configuración.
 */
export async function bootstrap() {
  const rt = runtime();
  if (rt.bootedAt) return;
  const prisma = getPrisma();

  await prisma.business.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1, name: "[taller demo]" },
  });
  await prisma.aiSettings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
  await prisma.whatsAppState.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });

  await ensureAdmin();
  rt.bootedAt = new Date();
}

export async function ensureAdmin() {
  const prisma = getPrisma();
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    console.warn("[arranque] Falta ADMIN_EMAIL o ADMIN_PASSWORD en .env: no se crea el administrador.");
    return;
  }
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return;

  await createUserWithPassword({
    name: process.env.ADMIN_NAME?.trim() || "Administrador",
    email,
    password,
    role: "ADMIN",
  });
  console.log(`[arranque] Administrador creado: ${email}`);
}

export async function createUserWithPassword(input: {
  name: string;
  email: string;
  password: string;
  role: "ADMIN" | "EMPLEADO";
}) {
  const prisma = getPrisma();
  const id = randomUUID();
  const hash = await hashPassword(input.password);
  return prisma.user.create({
    data: {
      id,
      name: input.name,
      email: input.email.toLowerCase(),
      emailVerified: true,
      role: input.role,
      accounts: {
        create: { id: randomUUID(), accountId: id, providerId: "credential", password: hash },
      },
    },
  });
}
