"use client";

import { useEffect, useState, useTransition } from "react";
import { Check, ChevronsUpDown, KeyRound, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { useSubmitWithoutReset, useToastAction } from "@/hooks/use-toast-action";
import { formatPhone } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ModelInfo } from "@/server/ai/openrouter";
import { getModels, saveModelSettings } from "./ai-actions";

type Props = {
  settings: { enabled: boolean; model: string | null; temperature: number; replyDelaySeconds: number; testNumbers: string };
  hasKey: boolean;
};

function price(m: ModelInfo) {
  if (m.promptPerMillion === null || m.completionPerMillion === null) return "";
  if (m.promptPerMillion === 0 && m.completionPerMillion === 0) return "gratis";
  const f = (n: number) => (n < 1 ? n.toFixed(2) : n.toFixed(n < 10 ? 2 : 0)).replace(".", ",");
  return `${f(m.promptPerMillion)} $ / ${f(m.completionPerMillion)} $ por millón`;
}

export function ModelSettings({ settings, hasKey }: Props) {
  const [enabled, setEnabled] = useState(settings.enabled);
  const [model, setModel] = useState(settings.model ?? "");
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, startLoading] = useTransition();
  const [, action, pending] = useToastAction(saveModelSettings);
  const onSubmit = useSubmitWithoutReset(action);

  function load(force = false) {
    startLoading(async () => {
      const r = await getModels(force);
      setModels(r.models);
      setError(r.error ?? null);
      // Si no hay modelo elegido, se preselecciona el recomendado (Gemini Flash)
      setModel((cur) => cur || r.recommended || "");
    });
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => load(), []);

  const current = models.find((m) => m.id === model);
  const numbers = settings.testNumbers.split(",").filter(Boolean);

  return (
    <form onSubmit={onSubmit}>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            Asistente de WhatsApp
            <Badge variant={enabled ? "default" : "secondary"}>{enabled ? "Activado" : "Apagado"}</Badge>
          </CardTitle>
          <CardDescription>
            Contesta a los clientes por WhatsApp, da citas y pasa la conversación a una persona cuando hace falta.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center gap-2 text-sm">
            <KeyRound className="size-4 text-muted-foreground" />
            {hasKey ? (
              <span>Clave de OpenRouter configurada en el servidor.</span>
            ) : (
              <span className="text-destructive">
                Falta la clave. Añade <code className="rounded bg-muted px-1">OPENROUTER_API_KEY</code> al archivo .env y reinicia el servidor.
              </span>
            )}
          </div>

          <label className="flex items-center justify-between gap-4 rounded-lg border p-3">
            <span>
              <span className="block text-sm font-medium">Responder automáticamente</span>
              <span className="block text-xs text-muted-foreground">
                Se puede pausar en cada conversación desde la bandeja. Si alguien del equipo contesta, se pausa sola.
              </span>
            </span>
            <Switch name="enabled" checked={enabled} onCheckedChange={setEnabled} />
          </label>

          <div className="space-y-2">
            <Label>Modelo</Label>
            <input type="hidden" name="model" value={model} />
            <div className="flex gap-2">
              <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild>
                  <Button type="button" variant="outline" role="combobox" className="min-w-0 flex-1 justify-between font-normal">
                    <span className="truncate">{current ? current.name : model || (loading ? "Cargando modelos…" : "Elige un modelo")}</span>
                    <ChevronsUpDown className="opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[min(32rem,90vw)] p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Buscar modelo (gemini, gpt, claude…)" />
                    <CommandList>
                      <CommandEmpty>{loading ? "Cargando…" : "No hay modelos con ese nombre"}</CommandEmpty>
                      <CommandGroup>
                        {models.map((m) => (
                          <CommandItem
                            key={m.id}
                            value={`${m.name} ${m.id}`}
                            onSelect={() => {
                              setModel(m.id);
                              setOpen(false);
                            }}
                          >
                            <Check className={cn("size-4", m.id === model ? "opacity-100" : "opacity-0")} />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate">{m.name}</span>
                              <span className="block truncate text-xs text-muted-foreground">
                                {m.id} {price(m) && `· ${price(m)}`}
                              </span>
                            </span>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
              <Button type="button" variant="outline" size="icon" onClick={() => load(true)} disabled={loading} aria-label="Recargar modelos">
                <RefreshCw className={cn(loading && "animate-spin")} />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              {error
                ? error
                : current
                  ? `${current.id}${price(current) ? ` · ${price(current)}` : ""}`
                  : "Solo aparecen modelos de OpenRouter que pueden usar herramientas (dar citas, consultar datos…)."}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="temperature">Creatividad (temperatura)</Label>
              <Input id="temperature" name="temperature" type="number" step="0.1" min="0" max="1.5" defaultValue={settings.temperature} />
              <p className="text-xs text-muted-foreground">Entre 0,2 y 0,5 da respuestas fiables y naturales.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="replyDelaySeconds">Espera antes de responder (segundos)</Label>
              <Input id="replyDelaySeconds" name="replyDelaySeconds" type="number" min="0" max="60" defaultValue={settings.replyDelaySeconds} />
              <p className="text-xs text-muted-foreground">Da tiempo a que el cliente termine de escribir varios mensajes seguidos.</p>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="testNumbers">Modo prueba: responder solo a estos números</Label>
            <Input id="testNumbers" name="testNumbers" placeholder="600 11 22 33, 611 44 55 66" defaultValue={numbers.map(formatPhone).join(", ")} />
            <p className="text-xs text-muted-foreground">
              {numbers.length
                ? `Ahora solo responde a ${numbers.length === 1 ? "este número" : `estos ${numbers.length} números`}. Al resto no les contesta.`
                : "Vacío: responde a todos los clientes."}
            </p>
          </div>
        </CardContent>
        <CardFooter className="justify-end">
          <Button type="submit" disabled={pending}>
            Guardar
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
