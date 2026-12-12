import type { Metadata } from "next";
import { addDays, endOfMonth, endOfWeek, startOfMonth, startOfWeek } from "date-fns";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { dayKey, fromMadrid, madrid } from "@/lib/dates";
import { formatPhone } from "@/lib/format";
import { getAppointmentOptions } from "@/server/options";
import { getScheduleConfig } from "@/server/scheduling";
import { CalendarView, type CalAppt, type CalView } from "./calendar-view";

export const metadata: Metadata = { title: "Calendario" };

export default async function CalendarioPage({ searchParams }: PageProps<"/calendario">) {
  await requireUser();
  const sp = await searchParams;
  const view: CalView = sp.vista === "mes" || sp.vista === "dia" ? sp.vista : "semana";
  const anchor = typeof sp.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.fecha) ? sp.fecha : dayKey();
  const a = madrid(fromMadrid(anchor, "12:00"));

  let from: string;
  let to: string; // exclusivo
  if (view === "mes") {
    from = dayKey(startOfWeek(startOfMonth(a), { weekStartsOn: 1 }));
    to = dayKey(addDays(endOfWeek(endOfMonth(a), { weekStartsOn: 1 }), 1));
  } else if (view === "semana") {
    from = dayKey(startOfWeek(a, { weekStartsOn: 1 }));
    to = dayKey(addDays(fromMadrid(from, "12:00"), 7));
  } else {
    from = anchor;
    to = dayKey(addDays(fromMadrid(anchor, "12:00"), 1));
  }

  const [appointments, options, config] = await Promise.all([
    prisma.appointment.findMany({
      where: { startsAt: { gte: fromMadrid(from), lt: fromMadrid(to) } },
      orderBy: { startsAt: "asc" },
      include: {
        contact: { select: { name: true, phone: true } },
        vehicle: { select: { plate: true, make: true, model: true } },
        service: { select: { name: true } },
        assignee: { select: { name: true } },
      },
    }),
    getAppointmentOptions(),
    getScheduleConfig(),
  ]);

  const appts: CalAppt[] = appointments.map((x) => ({
    id: x.id,
    startsAt: x.startsAt.toISOString(),
    durationMinutes: x.durationMinutes,
    status: x.status,
    origin: x.origin,
    notes: x.notes,
    contactId: x.contactId,
    contactName: x.contact.name || formatPhone(x.contact.phone) || "Sin nombre",
    vehicleId: x.vehicleId,
    vehicle: x.vehicle ? { plate: x.vehicle.plate, label: [x.vehicle.make, x.vehicle.model].filter(Boolean).join(" ") } : null,
    serviceId: x.serviceId,
    serviceName: x.service?.name ?? null,
    assigneeId: x.assigneeId,
    assigneeName: x.assignee?.name ?? null,
  }));

  // Horario para sombrear las horas cerradas
  const hours: Record<number, [string, string][]> = {};
  for (const [wd, h] of config.hours) hours[wd] = h.isOpen ? h.ranges : [];
  const holidays = Object.fromEntries(config.holidays);

  return (
    <CalendarView
      view={view}
      anchor={anchor}
      from={from}
      to={to}
      appointments={appts}
      options={options}
      hours={hours}
      holidays={holidays}
      capacity={config.capacity}
      explicitView={typeof sp.vista === "string"}
    />
  );
}
