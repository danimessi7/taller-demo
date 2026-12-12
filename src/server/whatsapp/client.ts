import { runtime } from "../runtime";
import type { WaSnapshot, WhatsAppApi } from "./types";

/** Gestor de WhatsApp del proceso (lo crea server.ts al arrancar). */
export function getWhatsApp(): WhatsAppApi | null {
  return (runtime().services.whatsapp as WhatsAppApi | undefined) ?? null;
}

export function whatsappSnapshot(): WaSnapshot {
  return getWhatsApp()?.snapshot() ?? { status: "DESCONECTADO", qr: null, phone: null, lastError: "El gestor de WhatsApp no está arrancado" };
}
