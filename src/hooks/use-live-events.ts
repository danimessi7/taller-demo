"use client";

import { useEffect, useRef } from "react";

export type LiveEvent = { type: string } & Record<string, unknown>;

const TYPES = ["message", "conversation", "appointment", "lead", "contact", "whatsapp", "ai", "ailog", "hola"];

/** Escucha /api/eventos. EventSource reconecta solo si se corta. */
export function useLiveEvents(onEvent: (e: LiveEvent) => void, types: string[] = TYPES) {
  const ref = useRef(onEvent);
  useEffect(() => {
    ref.current = onEvent;
  });
  const key = types.join(",");
  useEffect(() => {
    const es = new EventSource("/api/eventos");
    const handler = (ev: MessageEvent) => {
      try {
        ref.current({ type: ev.type, ...JSON.parse(ev.data) });
      } catch {}
    };
    for (const t of key.split(",")) es.addEventListener(t, handler as EventListener);
    return () => es.close();
  }, [key]);
}
