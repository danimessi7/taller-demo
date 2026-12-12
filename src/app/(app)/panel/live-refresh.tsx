"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";
import { useLiveEvents } from "@/hooks/use-live-events";

/** Refresca el panel cuando llegan mensajes o cambian citas (como mucho cada 3 s). */
export function LiveRefresh() {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useLiveEvents(
    () => {
      if (timer.current) return;
      timer.current = setTimeout(() => {
        timer.current = null;
        router.refresh();
      }, 3000);
    },
    ["message", "conversation", "appointment", "whatsapp"],
  );
  return null;
}
