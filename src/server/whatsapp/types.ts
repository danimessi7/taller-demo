/**
 * Contrato del gestor de WhatsApp tal y como lo ve el código de Next.js.
 * Next.js no importa Baileys: llega a la instancia única por globalThis.
 */
export type WaStatus = "DESCONECTADO" | "ESPERANDO_QR" | "CONECTADO";

export type WaSnapshot = {
  status: WaStatus;
  qr: string | null; // imagen PNG en data URL
  phone: string | null;
  lastError: string | null;
};

export type WhatsAppApi = {
  snapshot(): WaSnapshot;
  connect(): Promise<void>;
  logout(): Promise<void>;
  sendText(jid: string, text: string): Promise<string | null>;
  setTyping(jid: string, typing: boolean): Promise<void>;
  markRead(jid: string, messageIds: string[]): Promise<void>;
};
