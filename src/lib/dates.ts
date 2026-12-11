import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { es } from "date-fns/locale";

export const TZ = "Europe/Madrid";

/** Fecha en hora de Madrid. */
export function madrid(date: Date | number | string = new Date()) {
  return new TZDate(new Date(date), TZ);
}

/** Formatea en español de España y hora de Madrid. */
export function fmt(date: Date | number | string, pattern = "d MMM yyyy, HH:mm") {
  return format(madrid(date), pattern, { locale: es });
}

/** Crea una fecha a partir de día y hora de Madrid ("2026-12-14", "09:30"). */
export function fromMadrid(day: string, time = "00:00") {
  const [y, m, d] = day.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  return new Date(new TZDate(y, m - 1, d, hh, mm, 0, TZ).getTime());
}

/** "YYYY-MM-DD" del día en Madrid. */
export function dayKey(date: Date | number | string = new Date()) {
  return format(madrid(date), "yyyy-MM-dd");
}
