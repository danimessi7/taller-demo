"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useSubmitWithoutReset, useToastAction } from "@/hooks/use-toast-action";
import { saveNotices } from "./ai-actions";

type Props = {
  settings: { readyNoticeEnabled: boolean; readyNoticeTemplate: string; reminderEnabled: boolean; reminderTemplate: string };
  vars: string[];
  testMode: boolean;
};

export function NoticesSettings({ settings, vars, testMode }: Props) {
  const [ready, setReady] = useState(settings.readyNoticeEnabled);
  const [reminder, setReminder] = useState(settings.reminderEnabled);
  const [, action, pending] = useToastAction(saveNotices);
  const onSubmit = useSubmitWithoutReset(action);
  return (
    <form onSubmit={onSubmit}>
      <Card>
        <CardHeader>
          <CardTitle>Avisos automáticos</CardTitle>
          <CardDescription>
            Mensajes que se envían solos por WhatsApp. Puedes usar {vars.join(", ")}.
            {testMode && " Con el modo prueba activo, solo se envían a los números de prueba."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <section className="space-y-3">
            <label className="flex items-center justify-between gap-4">
              <span>
                <span className="block text-sm font-medium">«Listo para recoger»</span>
                <span className="block text-xs text-muted-foreground">Se envía al pasar la cita a «Listo para recoger», una sola vez por cita.</span>
              </span>
              <Switch name="readyNoticeEnabled" checked={ready} onCheckedChange={setReady} />
            </label>
            <Label htmlFor="readyNoticeTemplate" className="sr-only">
              Mensaje de listo para recoger
            </Label>
            <Textarea id="readyNoticeTemplate" name="readyNoticeTemplate" defaultValue={settings.readyNoticeTemplate} rows={3} />
          </section>
          <section className="space-y-3">
            <label className="flex items-center justify-between gap-4">
              <span>
                <span className="block text-sm font-medium">Recordatorio el día anterior</span>
                <span className="block text-xs text-muted-foreground">
                  Para las citas pendientes o confirmadas de mañana. Se envía entre las 10:00 y las 20:00.
                </span>
              </span>
              <Switch name="reminderEnabled" checked={reminder} onCheckedChange={setReminder} />
            </label>
            <Label htmlFor="reminderTemplate" className="sr-only">
              Mensaje de recordatorio
            </Label>
            <Textarea id="reminderTemplate" name="reminderTemplate" defaultValue={settings.reminderTemplate} rows={3} />
          </section>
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
