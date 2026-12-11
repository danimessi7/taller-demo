"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { formatDistanceToNowStrict } from "date-fns";
import { es } from "date-fns/locale";
import { ExternalLink, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useToastAction } from "@/hooks/use-toast-action";
import { LEAD_STAGES } from "@/lib/labels";
import { formatEuros, formatPhone } from "@/lib/format";
import { cn } from "@/lib/utils";
import { initials } from "@/components/app/app-sidebar";
import type { LeadStage } from "@/generated/prisma/enums";
import { moveLead, saveLead } from "./actions";

export type BoardLead = {
  id: string;
  stage: LeadStage;
  contactId: string;
  contactName: string | null;
  phone: string | null;
  serviceInterest: string | null;
  estimatedValue: number | null;
  ownerId: string | null;
  ownerName: string | null;
  lastActivityAt: string;
};

type Columns = Record<LeadStage, BoardLead[]>;

const STAGE_COLOR: Record<LeadStage, string> = {
  NUEVO: "bg-sky-500",
  EN_CONVERSACION: "bg-indigo-500",
  PRESUPUESTO_ENVIADO: "bg-amber-500",
  CITA_AGENDADA: "bg-violet-500",
  GANADO: "bg-emerald-500",
  PERDIDO: "bg-slate-400",
};

function relative(iso: string) {
  const d = new Date(iso);
  if (Date.now() - d.getTime() < 60_000) return "ahora mismo";
  return formatDistanceToNowStrict(d, { locale: es, addSuffix: true });
}

function group(leads: BoardLead[]): Columns {
  const cols = Object.fromEntries(LEAD_STAGES.map((s) => [s.value, [] as BoardLead[]])) as unknown as Columns;
  for (const l of leads) cols[l.stage].push(l);
  return cols;
}

export function LeadBoard({
  initial,
  staff,
  freeContacts,
}: {
  initial: BoardLead[];
  staff: { id: string; name: string }[];
  freeContacts: { id: string; name: string | null; phone: string | null }[];
}) {
  const [cols, setCols] = useState<Columns>(() => group(initial));
  const [synced, setSynced] = useState(initial);
  if (synced !== initial) {
    // Datos nuevos del servidor (tras guardar o refrescar)
    setSynced(initial);
    setCols(group(initial));
  }
  const [active, setActive] = useState<BoardLead | null>(null);
  const [editing, setEditing] = useState<BoardLead | "new" | null>(null);
  const [, start] = useTransition();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const findStage = (id: string): LeadStage | null => {
    if ((LEAD_STAGES.map((s) => s.value) as string[]).includes(id)) return id as LeadStage;
    for (const s of LEAD_STAGES) if (cols[s.value].some((l) => l.id === id)) return s.value;
    return null;
  };

  const onDragStart = (e: DragStartEvent) => {
    const stage = findStage(String(e.active.id));
    setActive(stage ? (cols[stage].find((l) => l.id === e.active.id) ?? null) : null);
  };

  const onDragOver = (e: DragOverEvent) => {
    const { active: a, over } = e;
    if (!over) return;
    const from = findStage(String(a.id));
    const to = findStage(String(over.id));
    if (!from || !to || from === to) return;
    setCols((prev) => {
      const item = prev[from].find((l) => l.id === a.id);
      if (!item) return prev;
      const overIndex = prev[to].findIndex((l) => l.id === over.id);
      const index = overIndex >= 0 ? overIndex : prev[to].length;
      const next = { ...prev, [from]: prev[from].filter((l) => l.id !== a.id), [to]: [...prev[to]] };
      next[to].splice(index, 0, { ...item, stage: to });
      return next;
    });
  };

  const onDragEnd = (e: DragEndEvent) => {
    setActive(null);
    const { active: a, over } = e;
    if (!over) return;
    const stage = findStage(String(a.id));
    if (!stage) return;
    let list = cols[stage];
    const oldIndex = list.findIndex((l) => l.id === a.id);
    const overIndex = list.findIndex((l) => l.id === over.id);
    if (overIndex >= 0 && overIndex !== oldIndex) {
      list = arrayMove(list, oldIndex, overIndex);
      setCols((prev) => ({ ...prev, [stage]: list }));
    }
    const index = list.findIndex((l) => l.id === a.id);
    const original = initial.find((l) => l.id === a.id);
    start(async () => {
      const r = await moveLead(String(a.id), stage, index);
      if (!r.ok) {
        toast.error(r.error);
        setCols(group(initial));
      } else if (original && original.stage !== stage) {
        toast.success(`Movido a «${LEAD_STAGES.find((s) => s.value === stage)?.label}»`);
      }
    });
  };

  return (
    <>
      <div className="flex items-center justify-end gap-2 px-4 pt-3 md:px-6">
        <Button size="sm" onClick={() => setEditing("new")} disabled={freeContacts.length === 0}>
          <Plus /> Nuevo potencial
        </Button>
      </div>
      <DndContext id="potenciales" sensors={sensors} collisionDetection={closestCorners} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd}>
        <div className="flex min-h-0 flex-1 snap-x snap-mandatory gap-3 overflow-x-auto p-4 md:px-6">
          {LEAD_STAGES.map((s) => (
            <Column key={s.value} stage={s.value} label={s.label} leads={cols[s.value]} onOpen={setEditing} />
          ))}
        </div>
        <DragOverlay>{active ? <LeadCard lead={active} overlay /> : null}</DragOverlay>
      </DndContext>
      <LeadDialog
        value={editing}
        onClose={() => setEditing(null)}
        staff={staff}
        freeContacts={freeContacts}
      />
    </>
  );
}

function Column({ stage, label, leads, onOpen }: { stage: LeadStage; label: string; leads: BoardLead[]; onOpen: (l: BoardLead) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  const sum = leads.reduce((s, l) => s + (l.estimatedValue ?? 0), 0);
  return (
    <section className="flex w-72 shrink-0 snap-start flex-col rounded-lg bg-muted/60" aria-label={label}>
      <header className="flex items-center gap-2 px-3 py-2">
        <span className={cn("size-2 rounded-full", STAGE_COLOR[stage])} />
        <h2 className="text-sm font-medium">{label}</h2>
        <span className="text-xs text-muted-foreground">{leads.length}</span>
        {sum > 0 && <span className="ml-auto text-xs text-muted-foreground tabular-nums">{formatEuros(sum)}</span>}
      </header>
      <SortableContext id={stage} items={leads.map((l) => l.id)} strategy={verticalListSortingStrategy}>
        <div ref={setNodeRef} className={cn("flex min-h-24 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2", isOver && "bg-primary/5")}>
          {leads.map((l) => (
            <SortableCard key={l.id} lead={l} onOpen={onOpen} />
          ))}
        </div>
      </SortableContext>
    </section>
  );
}

function SortableCard({ lead, onOpen }: { lead: BoardLead; onOpen: (l: BoardLead) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: lead.id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(isDragging && "opacity-40")}
      {...attributes}
      {...listeners}
      onClick={() => onOpen(lead)}
    >
      <LeadCard lead={lead} />
    </div>
  );
}

function LeadCard({ lead, overlay }: { lead: BoardLead; overlay?: boolean }) {
  return (
    <article
      className={cn(
        "cursor-grab space-y-2 rounded-md border bg-card p-3 text-sm shadow-xs select-none active:cursor-grabbing",
        overlay && "rotate-2 shadow-lg",
      )}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{lead.contactName || formatPhone(lead.phone) || "Sin nombre"}</p>
          <p className="truncate text-xs text-muted-foreground">{lead.serviceInterest || "Sin servicio de interés"}</p>
        </div>
        {lead.estimatedValue !== null && <span className="text-xs font-medium tabular-nums">{formatEuros(lead.estimatedValue)}</span>}
      </div>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {lead.ownerName ? (
          <span className="flex items-center gap-1">
            <Avatar className="size-5">
              <AvatarFallback className="text-[10px]">{initials(lead.ownerName)}</AvatarFallback>
            </Avatar>
            {lead.ownerName.split(" ")[0]}
          </span>
        ) : (
          <span>Sin responsable</span>
        )}
        <span className="ml-auto">{relative(lead.lastActivityAt)}</span>
      </div>
    </article>
  );
}

function LeadDialog({
  value,
  onClose,
  staff,
  freeContacts,
}: {
  value: BoardLead | "new" | null;
  onClose: () => void;
  staff: { id: string; name: string }[];
  freeContacts: { id: string; name: string | null; phone: string | null }[];
}) {
  const lead = value && value !== "new" ? value : null;
  const [, action, pending] = useToastAction(saveLead, onClose);
  const key = lead ? lead.id : "new";
  return (
    <Dialog open={value !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form key={key} action={action} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{lead ? lead.contactName || formatPhone(lead.phone) : "Nuevo potencial"}</DialogTitle>
            <DialogDescription>
              {lead ? (
                <Link href={`/contactos/${lead.contactId}`} className="inline-flex items-center gap-1 underline">
                  Ver ficha del contacto <ExternalLink className="size-3" />
                </Link>
              ) : (
                "Elige un contacto que todavía no sea potencial."
              )}
            </DialogDescription>
          </DialogHeader>
          {lead ? (
            <input type="hidden" name="id" value={lead.id} />
          ) : (
            <div className="space-y-2">
              <Label>Contacto</Label>
              <Select name="contactId" required>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Elige un contacto" />
                </SelectTrigger>
                <SelectContent>
                  {freeContacts.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name || formatPhone(c.phone)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Etapa</Label>
              <Select name="stage" defaultValue={lead?.stage ?? "NUEVO"}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LEAD_STAGES.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Responsable</Label>
              <Select name="ownerId" defaultValue={lead?.ownerId ?? "none"}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin responsable</SelectItem>
                  {staff.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="serviceInterest">Servicio de interés</Label>
              <Input id="serviceInterest" name="serviceInterest" defaultValue={lead?.serviceInterest ?? ""} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="estimatedValue">Valor estimado (€)</Label>
              <Input id="estimatedValue" name="estimatedValue" inputMode="decimal" defaultValue={lead?.estimatedValue?.toString() ?? ""} />
            </div>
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
