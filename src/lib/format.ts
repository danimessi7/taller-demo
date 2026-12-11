/** Teléfono a formato E.164 sin "+": "611 22 33 44" → "34611223344". */
export function normalizePhone(input: string): string {
  let d = input.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  // Número español sin prefijo
  if (/^[6789]\d{8}$/.test(d)) d = "34" + d;
  return d;
}

/** "34611223344" → "+34 611 22 33 44". */
export function formatPhone(phone: string | null | undefined): string {
  if (!phone) return "";
  if (phone.startsWith("34") && phone.length === 11) {
    const n = phone.slice(2);
    return `+34 ${n.slice(0, 3)} ${n.slice(3, 5)} ${n.slice(5, 7)} ${n.slice(7)}`;
  }
  return `+${phone}`;
}

/** Matrícula sin espacios ni guiones y en mayúsculas: "1234-abc" → "1234ABC". */
export function normalizePlate(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** "1234ABC" → "1234 ABC" (formato actual español); el resto se deja igual. */
export function formatPlate(plate: string | null | undefined): string {
  if (!plate) return "";
  const m = /^(\d{4})([A-Z]{3})$/.exec(plate);
  return m ? `${m[1]} ${m[2]}` : plate;
}

const euro = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
export function formatEuros(value: number | string | { toString(): string } | null | undefined): string {
  if (value === null || value === undefined || value === "") return "";
  return euro.format(Number(value.toString()));
}

export function parseTags(tags: string | null | undefined): string[] {
  return (tags ?? "")
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
}

export function serializeTags(tags: string[]): string {
  return [...new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))].join(",");
}

export function vehicleLabel(v: { plate: string; make?: string | null; model?: string | null }) {
  return [v.make, v.model].filter(Boolean).join(" ") + (v.plate ? ` · ${formatPlate(v.plate)}` : "");
}
