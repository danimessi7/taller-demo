"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmButton } from "@/components/app/confirm-button";
import { useToastAction } from "@/hooks/use-toast-action";
import { deleteFaq, saveFaq } from "./ai-actions";

export type FaqRow = { id: number; question: string; answer: string };

export function FaqSettings({ faqs }: { faqs: FaqRow[] }) {
  const [editing, setEditing] = useState<FaqRow | "new" | null>(null);
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div className="space-y-1.5">
          <CardTitle>Preguntas frecuentes</CardTitle>
          <CardDescription>Respuestas que el asistente debe dar tal cual.</CardDescription>
        </div>
        <Button size="sm" onClick={() => setEditing("new")}>
          <Plus /> Añadir
        </Button>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {faqs.map((f) => (
            <li key={f.id} className="flex items-start gap-3 py-3">
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">{f.question}</p>
                <p className="text-muted-foreground whitespace-pre-wrap">{f.answer}</p>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setEditing(f)} aria-label="Editar pregunta">
                <Pencil />
              </Button>
              <ConfirmButton title="¿Eliminar esta pregunta?" onConfirm={() => deleteFaq(f.id)}>
                <Button variant="ghost" size="icon" aria-label="Eliminar pregunta">
                  <Trash2 />
                </Button>
              </ConfirmButton>
            </li>
          ))}
          {faqs.length === 0 && <li className="py-6 text-center text-sm text-muted-foreground">No hay preguntas.</li>}
        </ul>
      </CardContent>
      {editing && <FaqDialog faq={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

function FaqDialog({ faq, onClose }: { faq: FaqRow | null; onClose: () => void }) {
  const [, action, pending] = useToastAction(saveFaq, onClose);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form action={action} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{faq ? "Editar pregunta" : "Nueva pregunta"}</DialogTitle>
          </DialogHeader>
          <input type="hidden" name="id" value={faq?.id ?? ""} />
          <div className="space-y-2">
            <Label htmlFor="f-q">Pregunta</Label>
            <Input id="f-q" name="question" defaultValue={faq?.question} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="f-a">Respuesta</Label>
            <Textarea id="f-a" name="answer" defaultValue={faq?.answer} rows={4} required />
          </div>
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
