"use client";

import { useActionState, useState, useTransition } from "react";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { ActionResult } from "@/lib/actions";
import { createUser, setUserActive, updateUser } from "./actions";

type U = { id: string; name: string; email: string; role: "ADMIN" | "EMPLEADO" };

export function UserDialog({ mode, user }: { mode: "create" | "edit"; user?: U }) {
  const [open, setOpen] = useState(false);
  const [, action, pending] = useActionState<ActionResult | null, FormData>(async (prev, form) => {
    const result = await (mode === "create" ? createUser : updateUser)(prev, form);
    if (result.ok) {
      toast.success(result.message ?? "Hecho");
      setOpen(false);
    } else toast.error(result.error);
    return result;
  }, null);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {mode === "create" ? (
          <Button size="sm">
            <Plus /> Nuevo usuario
          </Button>
        ) : (
          <Button size="icon" variant="ghost" aria-label={`Editar ${user?.name}`}>
            <Pencil />
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Nuevo usuario" : "Editar usuario"}</DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? "Podrá entrar con este correo y esta contraseña."
              : "Deja la contraseña vacía para no cambiarla."}
          </DialogDescription>
        </DialogHeader>
        <form action={action} className="space-y-4">
          {user && <input type="hidden" name="id" value={user.id} />}
          <div className="space-y-2">
            <Label htmlFor="name">Nombre</Label>
            <Input id="name" name="name" defaultValue={user?.name} required />
          </div>
          {mode === "create" ? (
            <div className="space-y-2">
              <Label htmlFor="email">Correo electrónico</Label>
              <Input id="email" name="email" type="email" required />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{user?.email}</p>
          )}
          <div className="space-y-2">
            <Label htmlFor="password">{mode === "create" ? "Contraseña" : "Nueva contraseña"}</Label>
            <Input id="password" name="password" type="password" autoComplete="new-password" required={mode === "create"} />
          </div>
          <div className="space-y-2">
            <Label>Rol</Label>
            <Select name="role" defaultValue={user?.role ?? "EMPLEADO"}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="EMPLEADO">Empleado</SelectItem>
                <SelectItem value="ADMIN">Administrador</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {mode === "create" ? "Crear usuario" : "Guardar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function UserActiveToggle({ id, active, disabled }: { id: string; active: boolean; disabled?: boolean }) {
  const [pending, start] = useTransition();
  return (
    <label className="flex items-center gap-2 text-sm">
      <Switch
        checked={active}
        disabled={disabled || pending}
        onCheckedChange={(v) =>
          start(async () => {
            const r = await setUserActive(id, v);
            if (r.ok) toast.success(r.message);
            else toast.error(r.error);
          })
        }
        aria-label={active ? "Desactivar usuario" : "Activar usuario"}
      />
      <span className="hidden sm:inline">{active ? "Activo" : "Desactivado"}</span>
    </label>
  );
}
