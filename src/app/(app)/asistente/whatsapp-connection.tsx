"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, Loader2, LogOut, QrCode, Smartphone, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmButton } from "@/components/app/confirm-button";
import { useLiveEvents } from "@/hooks/use-live-events";
import { formatPhone } from "@/lib/format";
import { WHATSAPP_STATUS_LABEL } from "@/lib/labels";
import type { WaSnapshot } from "@/server/whatsapp/types";
import { connectWhatsApp, getWhatsAppState, logoutWhatsApp } from "./whatsapp-actions";

export function WhatsAppConnection({ initial }: { initial: WaSnapshot }) {
  const [state, setState] = useState(initial);
  const [pending, start] = useTransition();

  useLiveEvents(() => {
    getWhatsAppState().then(setState).catch(() => {});
  }, ["whatsapp", "hola"]);

  const tone =
    state.status === "CONECTADO"
      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
      : state.status === "ESPERANDO_QR"
        ? "border-amber-200 bg-amber-50 text-amber-800"
        : "border-slate-200 bg-slate-50 text-slate-700";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          WhatsApp
          <Badge variant="outline" className={tone}>
            {WHATSAPP_STATUS_LABEL[state.status]}
          </Badge>
        </CardTitle>
        <CardDescription>
          Conecta el número del taller escaneando el código con WhatsApp: Ajustes › Dispositivos vinculados › Vincular un
          dispositivo. La sesión se guarda y se reconecta sola al reiniciar.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {state.status === "CONECTADO" && (
          <div className="flex flex-wrap items-center gap-3">
            <CheckCircle2 className="size-8 text-emerald-600" />
            <div className="flex-1">
              <p className="text-sm text-muted-foreground">Número conectado</p>
              <p className="text-lg font-semibold tabular-nums">{formatPhone(state.phone)}</p>
            </div>
            <ConfirmButton
              title="¿Desconectar WhatsApp?"
              description="La bandeja dejará de recibir mensajes y el asistente no podrá responder hasta que vuelvas a escanear el código."
              confirmLabel="Desconectar"
              onConfirm={async () => {
                const r = await logoutWhatsApp();
                setState(await getWhatsAppState());
                return r;
              }}
            >
              <Button variant="outline">
                <LogOut /> Desconectar
              </Button>
            </ConfirmButton>
          </div>
        )}

        {state.status === "ESPERANDO_QR" && (
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
            {state.qr ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={state.qr} alt="Código QR para vincular WhatsApp" className="size-64 rounded-lg border bg-white p-2" />
            ) : (
              <div className="flex size-64 items-center justify-center rounded-lg border">
                <Loader2 className="animate-spin text-muted-foreground" />
              </div>
            )}
            <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
              <li>Abre WhatsApp en el móvil del taller.</li>
              <li>Ve a Ajustes › Dispositivos vinculados.</li>
              <li>Pulsa «Vincular un dispositivo» y escanea este código.</li>
              <li>El código se renueva solo cada pocos segundos.</li>
            </ol>
          </div>
        )}

        {state.status === "DESCONECTADO" && (
          <div className="flex flex-wrap items-center gap-3">
            <WifiOff className="size-8 text-muted-foreground" />
            <p className="flex-1 text-sm text-muted-foreground">WhatsApp no está conectado. Los mensajes no llegarán a la bandeja.</p>
            <Button
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await connectWhatsApp();
                  if (r.ok) toast.info(r.message);
                  else toast.error(r.error);
                })
              }
            >
              {pending ? <Loader2 className="animate-spin" /> : <QrCode />} Conectar
            </Button>
          </div>
        )}

        {state.lastError && state.status !== "CONECTADO" && <p className="text-sm text-amber-700">{state.lastError}</p>}
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Smartphone className="size-4" /> Usa preferiblemente un número de pruebas: WhatsApp no permite oficialmente este tipo de conexión.
        </p>
      </CardContent>
    </Card>
  );
}
