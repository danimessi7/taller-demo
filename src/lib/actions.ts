import { z } from "zod";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

export function zodError(error: z.ZodError): ActionResult {
  return { ok: false, error: error.issues[0]?.message ?? "Revisa los datos" };
}
