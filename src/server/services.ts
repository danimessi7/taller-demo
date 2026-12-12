import { runtime } from "./runtime";
import { startWhatsApp, stopWhatsApp } from "./whatsapp/manager";

/**
 * Arranque y parada de los servicios de fondo.
 * Fase 3: WhatsApp. Fase 4: motor de IA. Fase 5: planificador de avisos.
 */
export async function startServices() {
  const rt = runtime();
  if (rt.services.started) return;
  rt.services.started = true;
  await startWhatsApp();
}

export async function stopServices() {
  const rt = runtime();
  rt.services.started = false;
  await stopWhatsApp();
}
