"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ConfirmButton } from "@/components/app/confirm-button";
import { useSubmitWithoutReset, useToastAction } from "@/hooks/use-toast-action";
import { WEEKDAYS } from "@/lib/labels";
import { addHoliday, deleteHoliday, saveHours } from "./ai-actions";

export type HoursRow = { weekday: number; isOpen: boolean; openTime: string; closeTime: string; openTime2: string; closeTime2: string };
export type HolidayRow = { id: number; date: string; label: string; description: string };

function DayRow({ h }: { h: HoursRow }) {
  const [open, setOpen] = useState(h.isOpen);
  const wd = h.weekday;
  return (
    <div className="grid grid-cols-[6.5rem_auto_1fr] items-center gap-3 py-2 sm:grid-cols-[7rem_auto_1fr_1fr]">
      <span className="text-sm font-medium">{WEEKDAYS[wd - 1]}</span>
      <Switch name={`isOpen-${wd}`} checked={open} onCheckedChange={setOpen} aria-label={`${WEEKDAYS[wd - 1]} abierto`} />
      {open ? (
        <>
          <div className="flex items-center gap-1.5">
            <Input type="time" name={`open-${wd}`} defaultValue={h.openTime} className="w-28" aria-label="Apertura" />
            <span className="text-muted-foreground">–</span>
            <Input type="time" name={`close-${wd}`} defaultValue={h.closeTime} className="w-28" aria-label="Cierre" />
          </div>
          <div className="col-start-3 flex items-center gap-1.5 sm:col-start-auto">
            <Input type="time" name={`open2-${wd}`} defaultValue={h.openTime2} className="w-28" aria-label="Apertura de tarde" />
            <span className="text-muted-foreground">–</span>
            <Input type="time" name={`close2-${wd}`} defaultValue={h.closeTime2} className="w-28" aria-label="Cierre de tarde" />
          </div>
        </>
      ) : (
        <span className="text-sm text-muted-foreground">Cerrado</span>
      )}
    </div>
  );
}

export function HoursSettings({ hours, capacity, holidays }: { hours: HoursRow[]; capacity: number; holidays: HolidayRow[] }) {
  const [, action, pending] = useToastAction(saveHours);
  const onSubmit = useSubmitWithoutReset(action);
  const [formKey, setFormKey] = useState(0);
  const [, holidayAction, holidayPending] = useToastAction(addHoliday, () => setFormKey((k) => k + 1));
  return (
    <div className="space-y-4">
      <form onSubmit={onSubmit}>
        <Card>
          <CardHeader>
            <CardTitle>Horario y capacidad</CardTitle>
            <CardDescription>
              Hora de Madrid. El segundo tramo es para la jornada partida; déjalo vacío si no cerráis a mediodía. Lo usan el
              calendario y el asistente.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="divide-y">
              {hours.map((h) => (
                <DayRow key={h.weekday} h={h} />
              ))}
            </div>
            <div className="mt-4 max-w-xs space-y-2">
              <Label htmlFor="capacity">Citas a la vez (elevadores o puestos)</Label>
              <Input id="capacity" name="capacity" type="number" min={1} max={20} defaultValue={capacity} />
            </div>
          </CardContent>
          <CardFooter className="justify-end">
            <Button type="submit" disabled={pending}>
              Guardar horario
            </Button>
          </CardFooter>
        </Card>
      </form>

      <Card>
        <CardHeader>
          <CardTitle>Festivos y cierres</CardTitle>
          <CardDescription>Esos días no se dan citas.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form key={formKey} action={holidayAction} className="flex flex-wrap items-end gap-2">
            <div className="space-y-2">
              <Label htmlFor="h-date">Fecha</Label>
              <Input id="h-date" name="date" type="date" required className="w-40" />
            </div>
            <div className="min-w-48 flex-1 space-y-2">
              <Label htmlFor="h-desc">Motivo</Label>
              <Input id="h-desc" name="description" placeholder="Fiesta local, vacaciones…" required />
            </div>
            <Button type="submit" disabled={holidayPending}>
              Añadir
            </Button>
          </form>
          <ul className="divide-y">
            {holidays.map((h) => (
              <li key={h.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="w-44 shrink-0 capitalize">{h.label}</span>
                <span className="flex-1 text-muted-foreground">{h.description}</span>
                <ConfirmButton title="¿Quitar este festivo?" confirmLabel="Quitar" onConfirm={() => deleteHoliday(h.id)}>
                  <Button variant="ghost" size="icon" aria-label="Quitar festivo">
                    <Trash2 />
                  </Button>
                </ConfirmButton>
              </li>
            ))}
            {holidays.length === 0 && <li className="py-4 text-sm text-muted-foreground">No hay festivos próximos.</li>}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
