"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/app/confirm-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToastAction } from "@/hooks/use-toast-action";
import { formatPlate } from "@/lib/format";
import { createContact, deleteVehicle, saveVehicle, updateContact } from "./actions";

export function NewContactDialog() {
  const [open, setOpen] = useState(false);
  const [, action, pending] = useToastAction(createContact);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus /> Nuevo contacto
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nuevo contacto</DialogTitle>
          <DialogDescription>Los contactos que escriben por WhatsApp se crean solos.</DialogDescription>
        </DialogHeader>
        <form action={action} className="space-y-4">
          <Field id="name" label="Nombre" required />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="phone" label="Teléfono" type="tel" placeholder="600 000 000" />
            <Field id="email" label="Correo" type="email" />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field id="plate" label="Matrícula" placeholder="1234 ABC" />
            <Field id="make" label="Marca" />
            <Field id="model" label="Modelo" />
          </div>
          <Field id="tags" label="Etiquetas" placeholder="particular, habitual" />
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              Crear contacto
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ContactForm({
  contact,
}: {
  contact: { id: string; name: string; phone: string; email: string; tags: string; notes: string };
}) {
  const [, action, pending] = useToastAction(updateContact);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={contact.id} />
      <Field id="name" label="Nombre" defaultValue={contact.name} required />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="phone" label="Teléfono" type="tel" defaultValue={contact.phone} />
        <Field id="email" label="Correo" type="email" defaultValue={contact.email} />
      </div>
      <Field id="tags" label="Etiquetas (separadas por comas)" defaultValue={contact.tags} />
      <div className="space-y-2">
        <Label htmlFor="notes">Notas</Label>
        <Textarea id="notes" name="notes" rows={3} defaultValue={contact.notes} />
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          Guardar
        </Button>
      </div>
    </form>
  );
}

type V = { id: string; plate: string; make: string | null; model: string | null; year: number | null; mileage: number | null };

export function VehicleDialog({ contactId, vehicle }: { contactId: string; vehicle?: V }) {
  const [open, setOpen] = useState(false);
  const [, action, pending] = useToastAction(saveVehicle, () => setOpen(false));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {vehicle ? (
          <Button size="icon" variant="ghost" aria-label={`Editar ${formatPlate(vehicle.plate)}`}>
            <Pencil />
          </Button>
        ) : (
          <Button size="sm" variant="outline">
            <Plus /> Añadir vehículo
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{vehicle ? "Editar vehículo" : "Nuevo vehículo"}</DialogTitle>
          <DialogDescription>La matrícula no puede estar repetida.</DialogDescription>
        </DialogHeader>
        <form action={action} className="space-y-4">
          <input type="hidden" name="contactId" value={contactId} />
          {vehicle && <input type="hidden" name="id" value={vehicle.id} />}
          <Field id="plate" label="Matrícula" defaultValue={vehicle ? formatPlate(vehicle.plate) : ""} required />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="make" label="Marca" defaultValue={vehicle?.make ?? ""} />
            <Field id="model" label="Modelo" defaultValue={vehicle?.model ?? ""} />
            <Field id="year" label="Año" inputMode="numeric" defaultValue={vehicle?.year?.toString() ?? ""} />
            <Field id="mileage" label="Kilómetros" inputMode="numeric" defaultValue={vehicle?.mileage?.toString() ?? ""} />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteVehicleButton({ id, plate }: { id: string; plate: string }) {
  return (
    <ConfirmButton title={`¿Eliminar el vehículo ${formatPlate(plate)}?`} description="Sus citas se conservan, pero sin vehículo." onConfirm={() => deleteVehicle(id)}>
      <Button size="icon" variant="ghost" aria-label={`Eliminar ${formatPlate(plate)}`}>
        <Trash2 />
      </Button>
    </ConfirmButton>
  );
}

function Field({
  id,
  label,
  ...props
}: { id: string; label: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} {...props} />
    </div>
  );
}
