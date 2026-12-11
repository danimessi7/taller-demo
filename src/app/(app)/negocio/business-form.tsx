"use client";

import { useActionState, useState } from "react";
import { toast } from "sonner";
import { Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ActionResult } from "@/lib/actions";
import { saveBusiness } from "./actions";

type B = { name: string; address: string; phone: string; email: string; hasLogo: boolean; version: number };

export function BusinessForm({ business }: { business: B }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [remove, setRemove] = useState(false);
  const [, action, pending] = useActionState<ActionResult | null, FormData>(async (prev, form) => {
    const result = await saveBusiness(prev, form);
    if (result.ok) {
      toast.success(result.message);
      setPreview(null);
      setRemove(false);
    } else toast.error(result.error);
    return result;
  }, null);

  const showLogo = preview ?? (business.hasLogo && !remove ? `/logo?v=${business.version}` : null);

  return (
    <form action={action}>
      <Card>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-4">
            {showLogo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={showLogo} alt="Logotipo" className="size-16 rounded-lg border object-contain" />
            ) : (
              <div className="flex size-16 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <Wrench className="size-6" />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="logo">Logotipo</Label>
              <Input
                id="logo"
                name="logo"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  setPreview(f ? URL.createObjectURL(f) : null);
                  setRemove(false);
                }}
              />
              {business.hasLogo && !preview && (
                <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => setRemove(true)}>
                  Quitar logotipo
                </Button>
              )}
              <input type="hidden" name="removeLogo" value={remove ? "1" : "0"} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="name">Nombre del taller</Label>
            <Input id="name" name="name" defaultValue={business.name} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="address">Dirección</Label>
            <Input id="address" name="address" defaultValue={business.address} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="phone">Teléfono</Label>
              <Input id="phone" name="phone" type="tel" defaultValue={business.phone} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Correo</Label>
              <Input id="email" name="email" type="email" defaultValue={business.email} />
            </div>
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
