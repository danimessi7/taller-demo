"use client";

import { useState } from "react";
import { CalendarPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AppointmentDialog, type ApptOptions, type ApptValues } from "@/components/app/appointment-dialog";
import { AiBadge, StatusBadge } from "@/components/app/status-badge";
import { dayKey, fmt } from "@/lib/dates";
import { formatPlate } from "@/lib/format";
import type { AppointmentOrigin, AppointmentStatus } from "@/generated/prisma/enums";

type A = {
  id: string;
  startsAt: string;
  durationMinutes: number;
  status: AppointmentStatus;
  origin: AppointmentOrigin;
  notes: string | null;
  serviceId: number | null;
  serviceName: string | null;
  vehicleId: string | null;
  plate: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
};

export function ContactAppointments({ contactId, appointments, options }: { contactId: string; appointments: A[]; options: ApptOptions }) {
  const [open, setOpen] = useState(false);
  const [initial, setInitial] = useState<ApptValues>({ day: dayKey(), time: "09:00", contactId });
  const [now] = useState(() => Date.now());
  const upcoming = appointments.filter((a) => new Date(a.startsAt).getTime() >= now).reverse();
  const past = appointments.filter((a) => new Date(a.startsAt).getTime() < now);

  const edit = (a: A) => {
    setInitial({
      id: a.id,
      contactId,
      vehicleId: a.vehicleId,
      serviceId: a.serviceId,
      assigneeId: a.assigneeId,
      day: dayKey(a.startsAt),
      time: fmt(a.startsAt, "HH:mm"),
      durationMinutes: a.durationMinutes,
      status: a.status,
      notes: a.notes,
      origin: a.origin,
    });
    setOpen(true);
  };
  const create = () => {
    const c = options.contacts.find((x) => x.id === contactId);
    setInitial({ contactId, day: dayKey(), time: "09:00", vehicleId: c?.vehicles[0]?.id ?? null });
    setOpen(true);
  };

  const row = (a: A) => (
    <button
      key={a.id}
      type="button"
      onClick={() => edit(a)}
      className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-md border p-2 text-left text-sm hover:bg-muted/50"
    >
      <span className="w-36 shrink-0 font-medium tabular-nums">{fmt(a.startsAt, "EEE d MMM, HH:mm")}</span>
      <span className="min-w-0 flex-1 truncate">
        {a.serviceName || "Sin servicio"}
        {a.plate && <span className="ml-2 font-mono text-xs text-muted-foreground">{formatPlate(a.plate)}</span>}
      </span>
      {a.origin === "IA" && <AiBadge />}
      <StatusBadge status={a.status} />
    </button>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Citas</CardTitle>
        <CardAction>
          <Button size="sm" variant="outline" onClick={create}>
            <CalendarPlus /> Nueva cita
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground uppercase">Próximas</p>
          {upcoming.length === 0 ? <p className="text-sm text-muted-foreground">No tiene citas próximas.</p> : upcoming.map(row)}
        </div>
        {past.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase">Historial</p>
            {past.map(row)}
          </div>
        )}
      </CardContent>
      <AppointmentDialog open={open} onOpenChange={setOpen} options={options} initial={initial} lockContact />
    </Card>
  );
}
