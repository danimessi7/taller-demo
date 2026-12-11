"use client";

import { useMemo, useState } from "react";
import { Bot, Check, ChevronsUpDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToastAction } from "@/hooks/use-toast-action";
import { APPOINTMENT_STATUSES } from "@/lib/labels";
import { formatPhone, formatPlate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { saveAppointment } from "@/app/(app)/calendario/actions";

export type ApptOptions = {
  contacts: { id: string; name: string | null; phone: string | null; vehicles: { id: string; plate: string; make: string | null; model: string | null }[] }[];
  services: { id: number; name: string; durationMinutes: number }[];
  staff: { id: string; name: string }[];
};

export type ApptValues = {
  id?: string;
  contactId?: string;
  vehicleId?: string | null;
  serviceId?: number | null;
  assigneeId?: string | null;
  day: string;
  time: string;
  durationMinutes?: number;
  status?: string;
  notes?: string | null;
  origin?: "IA" | "MANUAL";
};

const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240, 300, 360, 480];

function durationLabel(m: number) {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

export function AppointmentDialog({
  open,
  onOpenChange,
  options,
  initial,
  lockContact,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  options: ApptOptions;
  initial: ApptValues;
  lockContact?: boolean;
}) {
  // El formulario se monta de nuevo cada vez que se abre con otros datos
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg">
        {open && (
          <AppointmentForm
            key={`${initial.id ?? "new"}-${initial.day}-${initial.time}-${initial.contactId ?? ""}`}
            options={options}
            initial={initial}
            lockContact={lockContact}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function AppointmentForm({
  options,
  initial,
  lockContact,
  onDone,
}: {
  options: ApptOptions;
  initial: ApptValues;
  lockContact?: boolean;
  onDone: () => void;
}) {
  const [, action, pending] = useToastAction(saveAppointment, onDone);
  const [contactId, setContactId] = useState(initial.contactId ?? "");
  const [vehicleId, setVehicleId] = useState(initial.vehicleId ?? "none");
  const [serviceId, setServiceId] = useState(initial.serviceId ? String(initial.serviceId) : "none");
  const [duration, setDuration] = useState(String(initial.durationMinutes ?? 60));
  const [pickerOpen, setPickerOpen] = useState(false);

  const contact = options.contacts.find((c) => c.id === contactId);
  const durations = useMemo(() => {
    const n = Number(duration);
    return DURATIONS.includes(n) ? DURATIONS : [...DURATIONS, n].sort((a, b) => a - b);
  }, [duration]);

  return (
    <form action={action} className="space-y-4">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          {initial.id ? "Editar cita" : "Nueva cita"}
          {initial.origin === "IA" && (
            <Badge variant="secondary" className="gap-1">
              <Bot className="size-3" /> Creada por la IA
            </Badge>
          )}
        </DialogTitle>
        <DialogDescription>Se comprueba el horario del taller y que haya elevador libre.</DialogDescription>
      </DialogHeader>

      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="contactId" value={contactId} />

      <div className="space-y-2">
        <Label>Contacto</Label>
        {lockContact && contact ? (
          <p className="text-sm font-medium">{contact.name || formatPhone(contact.phone)}</p>
        ) : (
          <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
            <PopoverTrigger asChild>
              <Button type="button" variant="outline" role="combobox" className="w-full justify-between font-normal">
                {contact ? contact.name || formatPhone(contact.phone) : "Elige un contacto"}
                <ChevronsUpDown className="opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
              <Command>
                <CommandInput placeholder="Nombre, teléfono o matrícula" />
                <CommandList>
                  <CommandEmpty>No hay coincidencias.</CommandEmpty>
                  <CommandGroup>
                    {options.contacts.map((c) => (
                      <CommandItem
                        key={c.id}
                        value={`${c.name ?? ""} ${c.phone ?? ""} ${c.vehicles.map((v) => v.plate).join(" ")}`}
                        onSelect={() => {
                          setContactId(c.id);
                          setVehicleId(c.vehicles[0]?.id ?? "none");
                          setPickerOpen(false);
                        }}
                      >
                        <Check className={cn(c.id === contactId ? "opacity-100" : "opacity-0")} />
                        <span className="truncate">{c.name || formatPhone(c.phone)}</span>
                        <span className="ml-auto truncate font-mono text-xs text-muted-foreground">
                          {c.vehicles.map((v) => formatPlate(v.plate)).join(", ")}
                        </span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Vehículo</Label>
          <Select name="vehicleId" value={vehicleId} onValueChange={setVehicleId}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Sin vehículo</SelectItem>
              {contact?.vehicles.map((v) => (
                <SelectItem key={v.id} value={v.id}>
                  {formatPlate(v.plate)} {[v.make, v.model].filter(Boolean).join(" ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Servicio</Label>
          <Select
            name="serviceId"
            value={serviceId}
            onValueChange={(v) => {
              setServiceId(v);
              const s = options.services.find((x) => String(x.id) === v);
              if (s) setDuration(String(s.durationMinutes));
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Sin servicio</SelectItem>
              {options.services.map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="day">Día</Label>
          <Input id="day" name="day" type="date" defaultValue={initial.day} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="time">Hora</Label>
          <Input id="time" name="time" type="time" step={900} defaultValue={initial.time} required />
        </div>
        <div className="col-span-2 space-y-2 sm:col-span-1">
          <Label>Duración</Label>
          <Select name="durationMinutes" value={duration} onValueChange={setDuration}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {durations.map((d) => (
                <SelectItem key={d} value={String(d)}>
                  {durationLabel(d)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Responsable</Label>
          <Select name="assigneeId" defaultValue={initial.assigneeId ?? "none"}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Sin asignar</SelectItem>
              {options.staff.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Estado</Label>
          <Select name="status" defaultValue={initial.status ?? "PENDIENTE"}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {APPOINTMENT_STATUSES.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="notes">Notas</Label>
        <Textarea id="notes" name="notes" rows={2} defaultValue={initial.notes ?? ""} />
      </div>

      <DialogFooter>
        <Button type="submit" disabled={pending || !contactId}>
          {initial.id ? "Guardar cita" : "Crear cita"}
        </Button>
      </DialogFooter>
    </form>
  );
}
