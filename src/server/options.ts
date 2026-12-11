import "server-only";
import { prisma } from "@/lib/db";
import type { ApptOptions } from "@/components/app/appointment-dialog";

/** Datos para el formulario de citas. */
export async function getAppointmentOptions(): Promise<ApptOptions> {
  const [contacts, services, staff] = await Promise.all([
    prisma.contact.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, phone: true, vehicles: { select: { id: true, plate: true, make: true, model: true } } },
    }),
    prisma.service.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true, durationMinutes: true } }),
    prisma.user.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return { contacts, services, staff };
}
