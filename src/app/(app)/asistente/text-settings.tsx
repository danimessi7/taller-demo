"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useSubmitWithoutReset, useToastAction } from "@/hooks/use-toast-action";
import { saveAiTexts } from "./ai-actions";

export type TextField = {
  name: string;
  label: string;
  value: string;
  help?: string;
  placeholder?: string;
  rows?: number; // sin rows = una línea
};

/** Formulario de textos del asistente (personalidad, instrucciones, conocimiento). */
export function TextSettings({ title, description, fields }: { title: string; description: string; fields: TextField[] }) {
  const [, action, pending] = useToastAction(saveAiTexts);
  const onSubmit = useSubmitWithoutReset(action);
  return (
    <form onSubmit={onSubmit}>
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {fields.map((f) => (
            <div key={f.name} className="space-y-2">
              <Label htmlFor={f.name}>{f.label}</Label>
              {f.rows ? (
                <Textarea id={f.name} name={f.name} defaultValue={f.value} rows={f.rows} placeholder={f.placeholder} />
              ) : (
                <Input id={f.name} name={f.name} defaultValue={f.value} placeholder={f.placeholder} />
              )}
              {f.help && <p className="text-xs text-muted-foreground">{f.help}</p>}
            </div>
          ))}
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
