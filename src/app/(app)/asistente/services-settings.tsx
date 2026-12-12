"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmButton } from "@/components/app/confirm-button";
import { useToastAction } from "@/hooks/use-toast-action";
import { formatEuros } from "@/lib/format";
import { deleteService, saveService } from "./ai-actions";

export type ServiceRow = {
  id: number;
  name: string;
  description: string | null;
  durationMinutes: number;
  priceFrom: number | null;
  requiresAssessment: boolean;
  active: boolean;
};

function duration(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
}

export function ServicesSettings({ services }: { services: ServiceRow[] }) {
  const [editing, setEditing] = useState<ServiceRow | "new" | null>(null);
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div className="space-y-1.5">
          <CardTitle>Servicios</CardTitle>
          <CardDescription>
            Lo que el asistente puede ofrecer y reservar. La duración ocupa el hueco en la agenda y el precio se da siempre
            como «desde».
          </CardDescription>
        </div>
        <Button size="sm" onClick={() => setEditing("new")}>
          <Plus /> Nuevo servicio
        </Button>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {services.map((s) => (
            <li key={s.id} className="flex items-start gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {s.name}
                  {!s.active && <Badge variant="secondary">Desactivado</Badge>}
                  {s.requiresAssessment && <Badge variant="outline">Requiere valoración</Badge>}
                </p>
                <p className="text-sm text-muted-foreground">
                  {duration(s.durationMinutes)} · {s.priceFrom !== null ? `desde ${formatEuros(s.priceFrom)}` : "sin precio"}
                </p>
                {s.description && <p className="mt-0.5 text-xs text-muted-foreground">{s.description}</p>}
              </div>
              <Button variant="ghost" size="icon" onClick={() => setEditing(s)} aria-label={`Editar ${s.name}`}>
                <Pencil />
              </Button>
              <ConfirmButton
                title={`¿Eliminar «${s.name}»?`}
                description="Las citas que ya tengan este servicio se quedan, pero sin servicio. Si solo quieres que no se ofrezca, desactívalo."
                onConfirm={() => deleteService(s.id)}
              >
                <Button variant="ghost" size="icon" aria-label={`Eliminar ${s.name}`}>
                  <Trash2 />
                </Button>
              </ConfirmButton>
            </li>
          ))}
          {services.length === 0 && <li className="py-8 text-center text-sm text-muted-foreground">No hay servicios.</li>}
        </ul>
      </CardContent>
      {editing && <ServiceDialog service={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

function ServiceDialog({ service, onClose }: { service: ServiceRow | null; onClose: () => void }) {
  const [, action, pending] = useToastAction(saveService, onClose);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form action={action} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{service ? "Editar servicio" : "Nuevo servicio"}</DialogTitle>
            <DialogDescription>El asistente usa estos datos al hablar con los clientes.</DialogDescription>
          </DialogHeader>
          <input type="hidden" name="id" value={service?.id ?? ""} />
          <div className="space-y-2">
            <Label htmlFor="s-name">Nombre</Label>
            <Input id="s-name" name="name" defaultValue={service?.name} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="s-desc">Descripción</Label>
            <Textarea id="s-desc" name="description" defaultValue={service?.description ?? ""} rows={2} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="s-dur">Duración (minutos)</Label>
              <Input id="s-dur" name="durationMinutes" type="number" min={15} step={15} defaultValue={service?.durationMinutes ?? 60} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="s-price">Precio desde (€)</Label>
              <Input id="s-price" name="priceFrom" inputMode="decimal" placeholder="Sin precio" defaultValue={service?.priceFrom ?? ""} />
            </div>
          </div>
          <label className="flex items-center justify-between gap-4 text-sm">
            Requiere valoración en el taller
            <Switch name="requiresAssessment" defaultChecked={service?.requiresAssessment ?? false} />
          </label>
          <label className="flex items-center justify-between gap-4 text-sm">
            Activo (el asistente lo ofrece)
            <Switch name="active" defaultChecked={service?.active ?? true} />
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pending}>
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
