"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmButton } from "@/components/app/confirm-button";
import { useLiveEvents } from "@/hooks/use-live-events";
import { cn } from "@/lib/utils";
import { clearAiLog } from "./ai-actions";

export type LogRow = {
  id: string;
  at: string; // ya formateada
  level: "INFO" | "AVISO" | "ERROR";
  kind: string;
  message: string;
  detail: string | null;
  durationMs: number | null;
  conversationId: string | null;
  contactName: string | null;
};

const LEVEL: Record<LogRow["level"], { label: string; className: string }> = {
  INFO: { label: "Info", className: "bg-sky-100 text-sky-800" },
  AVISO: { label: "Aviso", className: "bg-amber-100 text-amber-800" },
  ERROR: { label: "Error", className: "bg-red-100 text-red-800" },
};

export function AiLog({ rows }: { rows: LogRow[] }) {
  const router = useRouter();
  useLiveEvents(() => router.refresh(), ["ailog"]);
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div className="space-y-1.5">
          <CardTitle>Registro del asistente</CardTitle>
          <CardDescription>Cada respuesta, las herramientas que usó y los errores. Se muestran los 200 últimos.</CardDescription>
        </div>
        {rows.length > 0 && (
          <ConfirmButton
            title="¿Vaciar el registro?"
            description="Se borran todas las entradas. Las conversaciones no se tocan."
            confirmLabel="Vaciar"
            onConfirm={clearAiLog}
          >
            <Button variant="outline" size="sm">
              Vaciar
            </Button>
          </ConfirmButton>
        )}
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">Todavía no hay nada registrado.</p>
        ) : (
          <ul className="divide-y">
            {rows.map((r) => (
              <li key={r.id} className="py-2.5 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className={cn("border-0", LEVEL[r.level].className)}>{LEVEL[r.level].label}</Badge>
                  <span className="text-xs text-muted-foreground tabular-nums">{r.at}</span>
                  {r.durationMs !== null && <span className="text-xs text-muted-foreground">{(r.durationMs / 1000).toFixed(1).replace(".", ",")} s</span>}
                  {r.conversationId && (
                    <Link href={`/bandeja?c=${r.conversationId}`} className="text-xs text-primary hover:underline">
                      {r.contactName ?? "Ver conversación"}
                    </Link>
                  )}
                </div>
                <p className="mt-1">{r.message}</p>
                {r.detail && (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-xs text-muted-foreground">Detalle</summary>
                    <pre className="mt-1 max-h-72 overflow-auto rounded bg-muted p-2 text-[11px] whitespace-pre-wrap">{r.detail}</pre>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
