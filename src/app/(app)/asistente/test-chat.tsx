"use client";

import { useRef, useState, useTransition } from "react";
import { Bot, Loader2, RotateCcw, Send, UserRound, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { ToolTrace } from "@/server/ai/engine";
import { testChat } from "./ai-actions";

type Item =
  | { kind: "msg"; role: "user" | "assistant"; content: string; meta?: string }
  | { kind: "tools"; tools: ToolTrace[] }
  | { kind: "error"; content: string };

const TOOL_LABEL: Record<string, string> = {
  consultar_servicios: "Consultó los servicios",
  consultar_disponibilidad: "Consultó la disponibilidad",
  crear_cita: "Creó una cita (simulada)",
  cambiar_cita: "Cambió una cita (simulada)",
  cancelar_cita: "Canceló una cita (simulada)",
  estado_vehiculo: "Miró el estado del coche",
  guardar_datos_contacto: "Guardó datos del cliente (simulado)",
  derivar_a_persona: "Pasó la conversación a una persona",
};

export function TestChat({ assistantName }: { assistantName: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const bottom = useRef<HTMLDivElement>(null);

  function send() {
    const content = text.trim();
    if (!content || pending) return;
    const next: Item[] = [...items, { kind: "msg", role: "user", content }];
    setItems(next);
    setText("");
    const history = next.flatMap((i) => (i.kind === "msg" ? [{ role: i.role, content: i.content }] : []));
    start(async () => {
      const r = await testChat(history);
      setItems((cur) => [
        ...cur,
        ...(r.ok
          ? [
              ...(r.tools.length ? [{ kind: "tools" as const, tools: r.tools }] : []),
              {
                kind: "msg" as const,
                role: "assistant" as const,
                content: r.reply || "(sin respuesta)",
                meta: `${(r.durationMs / 1000).toFixed(1).replace(".", ",")} s${r.handedOver ? ` · Pasada a una persona${r.handedOver.urgent ? " (urgente)" : ""}: ${r.handedOver.reason}` : ""}`,
              },
            ]
          : [{ kind: "error" as const, content: r.error }]),
      ]);
      requestAnimationFrame(() => bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" }));
    });
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div className="space-y-1.5">
          <CardTitle>Probar asistente</CardTitle>
          <CardDescription>
            Escribe como si fueras un cliente. Usa la configuración guardada, pero no envía nada por WhatsApp y las citas
            y datos solo se simulan.
          </CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={() => setItems([])} disabled={pending || items.length === 0}>
          <RotateCcw /> Empezar de nuevo
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="h-[26rem] space-y-3 overflow-y-auto rounded-lg border bg-muted/40 p-3">
          {items.length === 0 && (
            <p className="py-16 text-center text-sm text-muted-foreground">
              Prueba con «Hola, ¿cuánto cuesta cambiar el aceite?» o «Quiero cita para el jueves».
            </p>
          )}
          {items.map((i, n) =>
            i.kind === "msg" ? (
              <div key={n} className={cn("flex", i.role === "user" ? "justify-start" : "justify-end")}>
                <div
                  className={cn(
                    "max-w-[80%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap shadow-xs",
                    i.role === "user" ? "bg-background" : "bg-indigo-600 text-white",
                  )}
                >
                  <p className={cn("mb-0.5 flex items-center gap-1 text-[11px] font-medium", i.role === "user" ? "text-muted-foreground" : "text-indigo-100")}>
                    {i.role === "user" ? <UserRound className="size-3" /> : <Bot className="size-3" />}
                    {i.role === "user" ? "Cliente (tú)" : assistantName}
                  </p>
                  {i.content}
                  {i.meta && <p className="mt-1 text-[11px] text-indigo-100">{i.meta}</p>}
                </div>
              </div>
            ) : i.kind === "tools" ? (
              <details key={n} className="ml-auto max-w-[80%] rounded-lg border border-dashed bg-background px-3 py-1.5 text-xs text-muted-foreground">
                <summary className="flex cursor-pointer items-center gap-1">
                  <Wrench className="size-3" /> {i.tools.map((t) => TOOL_LABEL[t.name] ?? t.name).join(" · ")}
                </summary>
                <div className="mt-2 space-y-2">
                  {i.tools.map((t, k) => (
                    <pre key={k} className="overflow-x-auto rounded bg-muted p-2 text-[11px] whitespace-pre-wrap">
                      {t.name}({t.args || "{}"}){"\n"}→ {JSON.stringify(t.result, null, 1)}
                    </pre>
                  ))}
                </div>
              </details>
            ) : (
              <p key={n} className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {i.content}
              </p>
            ),
          )}
          {pending && (
            <p className="flex items-center justify-end gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-3 animate-spin" /> {assistantName} está escribiendo…
            </p>
          )}
          <div ref={bottom} />
        </div>
        <div className="flex items-end gap-2">
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            rows={2}
            placeholder="Escribe un mensaje de cliente…"
            className="min-h-0 resize-none"
          />
          <Button onClick={send} disabled={pending || !text.trim()} size="icon" aria-label="Enviar">
            <Send />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
