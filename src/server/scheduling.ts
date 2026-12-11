import { addDays, addMinutes } from "date-fns";
import { getPrisma } from "./runtime";
import { dayKey, fmt, fromMadrid, madrid } from "@/lib/dates";

/**
 * Reglas de agenda del taller: horario por días, festivos y capacidad
 * (citas simultáneas = elevadores). Lo usan el calendario y el asistente de IA.
 */

const ACTIVE_STATUSES = ["PENDIENTE", "CONFIRMADA", "EN_TALLER"] as const;

type Range = { start: Date; end: Date };

export type ScheduleConfig = {
  capacity: number;
  hours: Map<number, { isOpen: boolean; ranges: [string, string][] }>;
  holidays: Map<string, string>;
};

export async function getScheduleConfig(): Promise<ScheduleConfig> {
  const prisma = getPrisma();
  const [settings, hours, holidays] = await Promise.all([
    prisma.aiSettings.findUnique({ where: { id: 1 }, select: { simultaneousCapacity: true } }),
    prisma.businessHours.findMany(),
    prisma.holiday.findMany(),
  ]);
  const map = new Map<number, { isOpen: boolean; ranges: [string, string][] }>();
  for (const h of hours) {
    const ranges: [string, string][] = [];
    if (h.isOpen && h.openTime && h.closeTime) ranges.push([h.openTime, h.closeTime]);
    if (h.isOpen && h.openTime2 && h.closeTime2) ranges.push([h.openTime2, h.closeTime2]);
    map.set(h.weekday, { isOpen: h.isOpen && ranges.length > 0, ranges });
  }
  return {
    capacity: Math.max(1, settings?.simultaneousCapacity ?? 2),
    hours: map,
    holidays: new Map(holidays.map((h) => [h.date, h.description])),
  };
}

/** Día ISO de la semana (1 = lunes … 7 = domingo) de un "YYYY-MM-DD" en Madrid. */
export function isoWeekday(day: string) {
  const d = madrid(fromMadrid(day, "12:00")).getDay();
  return d === 0 ? 7 : d;
}

/** Tramos abiertos de un día, como fechas reales. */
export function openRanges(config: ScheduleConfig, day: string): Range[] {
  if (config.holidays.has(day)) return [];
  const h = config.hours.get(isoWeekday(day));
  if (!h?.isOpen) return [];
  return h.ranges.map(([a, b]) => ({ start: fromMadrid(day, a), end: fromMadrid(day, b) }));
}

/**
 * Comprueba si una cita cabe. Devuelve null si cabe o un motivo en español.
 * Una cita larga puede pasar del tramo de mañana al de tarde (el coche se
 * queda en el taller), pero debe empezar y terminar dentro del horario.
 */
export async function checkSlot(
  start: Date,
  durationMinutes: number,
  opts: { excludeId?: string; config?: ScheduleConfig } = {},
): Promise<string | null> {
  const config = opts.config ?? (await getScheduleConfig());
  const end = addMinutes(start, durationMinutes);
  const day = dayKey(start);
  const holiday = config.holidays.get(day);
  if (holiday) return `El ${fmt(start, "d 'de' MMMM")} es festivo (${holiday}).`;
  const ranges = openRanges(config, day);
  if (ranges.length === 0) return `El taller está cerrado el ${fmt(start, "EEEE d 'de' MMMM")}.`;

  const startsInside = ranges.some((r) => start >= r.start && start < r.end);
  if (!startsInside) return `A las ${fmt(start, "HH:mm")} el taller está cerrado.`;
  const endDay = dayKey(end);
  const endRanges = endDay === day ? ranges : openRanges(config, endDay);
  const endsInside = endRanges.some((r) => end > r.start && end <= r.end);
  if (!endsInside) return `La cita terminaría a las ${fmt(end, "HH:mm")}, fuera del horario del taller.`;

  // Capacidad: en ningún momento puede haber más citas que elevadores.
  const prisma = getPrisma();
  const overlapping = await prisma.appointment.findMany({
    where: {
      id: opts.excludeId ? { not: opts.excludeId } : undefined,
      status: { in: [...ACTIVE_STATUSES] },
      startsAt: { lt: end, gte: addDays(start, -2) },
    },
    select: { startsAt: true, durationMinutes: true },
  });
  const busy = overlapping
    .map((a) => ({ start: a.startsAt, end: addMinutes(a.startsAt, a.durationMinutes) }))
    .filter((a) => a.end > start);
  if (maxConcurrent(busy, { start, end }) >= config.capacity) {
    return `No hay elevador libre: ya hay ${config.capacity} ${config.capacity === 1 ? "cita" : "citas"} a esa hora.`;
  }
  return null;
}

/** Máximo de citas simultáneas dentro de `window`. */
function maxConcurrent(busy: Range[], window: Range) {
  const points: [number, number][] = [];
  for (const b of busy) {
    const s = Math.max(b.start.getTime(), window.start.getTime());
    const e = Math.min(b.end.getTime(), window.end.getTime());
    if (s < e) points.push([s, 1], [e, -1]);
  }
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let cur = 0;
  let max = 0;
  for (const [, d] of points) {
    cur += d;
    max = Math.max(max, cur);
  }
  return max;
}

/**
 * Huecos libres para una duración, desde `from` durante `days` días.
 * Paso de 30 minutos. No ofrece huecos que ya hayan pasado.
 */
export async function findAvailableSlots(opts: {
  from?: Date;
  days?: number;
  durationMinutes: number;
  limit?: number;
  stepMinutes?: number;
}) {
  const config = await getScheduleConfig();
  const from = opts.from ?? new Date();
  const days = opts.days ?? 7;
  const step = opts.stepMinutes ?? 30;
  const limit = opts.limit ?? 20;
  const now = new Date();
  const slots: Date[] = [];
  for (let i = 0; i < days && slots.length < limit; i++) {
    const day = dayKey(addDays(from, i));
    for (const r of openRanges(config, day)) {
      for (let t = r.start; t < r.end && slots.length < limit; t = addMinutes(t, step)) {
        if (t <= now) continue;
        if ((await checkSlot(t, opts.durationMinutes, { config })) === null) slots.push(t);
      }
    }
  }
  return slots;
}
