"use server";

import { requireAdmin } from "@/lib/session";
import type { ActionResult } from "@/lib/actions";
import { getWhatsApp, whatsappSnapshot } from "@/server/whatsapp/client";
import type { WaSnapshot } from "@/server/whatsapp/types";

export async function getWhatsAppState(): Promise<WaSnapshot> {
  await requireAdmin();
  return whatsappSnapshot();
}

export async function connectWhatsApp(): Promise<ActionResult> {
  await requireAdmin();
  const wa = getWhatsApp();
  if (!wa) return { ok: false, error: "El gestor de WhatsApp no está arrancado. Reinicia el servidor con npm run dev." };
  void wa.connect();
  return { ok: true, message: "Generando código QR…" };
}

export async function logoutWhatsApp(): Promise<ActionResult> {
  await requireAdmin();
  const wa = getWhatsApp();
  if (!wa) return { ok: false, error: "El gestor de WhatsApp no está arrancado" };
  await wa.logout();
  return { ok: true, message: "WhatsApp desconectado" };
}
