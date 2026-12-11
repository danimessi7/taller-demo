"use client";

import { useMemo, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { DndContext, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { addDays, addMonths, addMinutes, addWeeks, format } from "date-fns";
import { es } from "date-fns/locale";
import { Bot, CalendarPlus, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { AppointmentDialog, type ApptOptions, type ApptValues } from "@/components/app/appointment-dialog";
import { STATUS_STYLE } from "@/components/app/status-badge";
import { useIsMobile } from "@/hooks/use-mobile";
import { dayKey, fmt, fromMadrid, madrid } from "@/lib/dates";
import { formatPlate } from "@/lib/format";
import { APPOINTMENT_STATUS_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { AppointmentOrigin, AppointmentStatus } from "@/generated/prisma/enums";
import { moveAppointment } from "./actions";

export type CalView = "mes" | "semana" | "dia";

export type CalAppt = {
  id: string;
  startsAt: string;
  durationMinutes: number;
  status: AppointmentStatus;
  origin: AppointmentOrigin;
  notes: string | null;
  contactId: string;
  contactName: string;
  vehicleId: string | null;
  vehicle: { plate: string; label: string } | null;
  serviceId: number | null;
  serviceName: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
};

type Props = {
  view: CalView;
  anchor: string;
  from: string;
  to: string;
  appointments: CalAppt[];
  options: ApptOptions;
  hours: Record<number, [string, string][]>;
  holidays: Record<string, string>;
  capacity: number;
  explicitView: boolean;
};

// Evita que soltar una cita arrastrada abra el formulario
let lastDragEnd = 0;

const SLOT_PX = 22; // 15 minutos
const PX_PER_MIN = SLOT_PX / 15;
const WEEKDAY_SHORT = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"];

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
const toHHMM = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const isoWeekday = (day: string) => {
  const d = madrid(fromMadrid(day, "12:00")).getDay();
  return d === 0 ? 7 : d;
};
const daysBetween = (from: string, to: string) => {
  const out: string[] = [];
  for (let d = from; d < to; d = dayKey(addDays(fromMadrid(d, "12:00"), 1))) out.push(d);
  return out;
};

export function CalendarView(props: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const isMobile = useIsMobile();
  const view: CalView = !props.explicitView && isMobile && props.view === "semana" ? "dia" : props.view;
  const [dialog, setDialog] = useState<{ open: boolean; initial: ApptValues }>({ open: false, initial: { day: props.anchor, time: "09:00" } });
  const [appts, setAppts] = useState(props.appointments);
  const [synced, setSynced] = useState(props.appointments);
  if (synced !== props.appointments) {
    setSynced(props.appointments);
    setAppts(props.appointments);
  }
  const [, start] = useTransition();

  const go = (next: { vista?: CalView; fecha?: string }) => {
    const params = new URLSearchParams({ vista: next.vista ?? view, fecha: next.fecha ?? props.anchor });
    router.push(`${pathname}?${params}`);
  };

  const anchorDate = fromMadrid(props.anchor, "12:00");
  const shift = (dir: 1 | -1) => {
    const d = view === "mes" ? addMonths(anchorDate, dir) : view === "semana" ? addWeeks(anchorDate, dir) : addDays(anchorDate, dir);
    go({ fecha: dayKey(d) });
  };

  const title =
    view === "mes"
      ? fmt(anchorDate, "MMMM yyyy")
      : view === "semana"
        ? `${fmt(fromMadrid(props.from, "12:00"), "d MMM")} – ${fmt(addDays(fromMadrid(props.from, "12:00"), 6), "d MMM yyyy")}`
        : fmt(anchorDate, "EEEE d 'de' MMMM");

  const openNew = (day: string, time = "09:00") => setDialog({ open: true, initial: { day, time } });
  const openEdit = (a: CalAppt) =>
    setDialog({
      open: true,
      initial: {
        id: a.id,
        contactId: a.contactId,
        vehicleId: a.vehicleId,
        serviceId: a.serviceId,
        assigneeId: a.assigneeId,
        day: dayKey(a.startsAt),
        time: fmt(a.startsAt, "HH:mm"),
        durationMinutes: a.durationMinutes,
        status: a.status,
        notes: a.notes,
        origin: a.origin,
      },
    });

  const move = (a: CalAppt, startsAt: Date) => {
    if (startsAt.getTime() === new Date(a.startsAt).getTime()) return;
    const prev = appts;
    setAppts((list) => list.map((x) => (x.id === a.id ? { ...x, startsAt: startsAt.toISOString() } : x)));
    start(async () => {
      const r = await moveAppointment(a.id, startsAt.toISOString());
      if (r.ok) toast.success(`Cita movida al ${fmt(startsAt, "EEEE d, HH:mm")}`);
      else {
        toast.error(r.error);
        setAppts(prev);
      }
    });
  };

  return (
    <div className="flex h-svh min-h-0 flex-col">
      <PageHeader
        title="Calendario"
        description={`${props.capacity} ${props.capacity === 1 ? "elevador" : "elevadores"} · las citas de la IA llevan la etiqueta IA`}
        actions={
          <Button size="sm" onClick={() => openNew(props.anchor < dayKey() ? dayKey() : props.anchor)}>
            <CalendarPlus /> <span className="hidden sm:inline">Nueva cita</span>
          </Button>
        }
      />
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2 md:px-6">
        <Button variant="outline" size="sm" onClick={() => go({ fecha: dayKey() })}>
          Hoy
        </Button>
        <div className="flex">
          <Button variant="ghost" size="icon" aria-label="Anterior" onClick={() => shift(-1)}>
            <ChevronLeft />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Siguiente" onClick={() => shift(1)}>
            <ChevronRight />
          </Button>
        </div>
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold capitalize sm:text-base">{title}</h2>
        <ToggleGroup type="single" variant="outline" size="sm" value={view} onValueChange={(v) => v && go({ vista: v as CalView })}>
          <ToggleGroupItem value="mes">Mes</ToggleGroupItem>
          <ToggleGroupItem value="semana">Semana</ToggleGroupItem>
          <ToggleGroupItem value="dia">Día</ToggleGroupItem>
        </ToggleGroup>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {view === "mes" ? (
          <MonthGrid {...props} appts={appts} onDay={(d) => go({ vista: "dia", fecha: d })} onNew={openNew} onEdit={openEdit} />
        ) : (
          <TimeGrid
            days={view === "dia" ? [props.anchor] : daysBetween(props.from, props.to)}
            appts={appts}
            hours={props.hours}
            holidays={props.holidays}
            onNew={openNew}
            onEdit={openEdit}
            onMove={move}
            onDay={(d) => go({ vista: "dia", fecha: d })}
          />
        )}
      </div>
      <AppointmentDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
        options={props.options}
        initial={dialog.initial}
      />
    </div>
  );
}

// ───────────────────────── Mes ─────────────────────────

function MonthGrid({
  from,
  to,
  anchor,
  appts,
  holidays,
  hours,
  onDay,
  onNew,
  onEdit,
}: Props & { appts: CalAppt[]; onDay: (d: string) => void; onNew: (d: string) => void; onEdit: (a: CalAppt) => void }) {
  const days = daysBetween(from, to);
  const month = anchor.slice(0, 7);
  const today = dayKey();
  const byDay = useMemo(() => {
    const m = new Map<string, CalAppt[]>();
    for (const a of appts) {
      const k = dayKey(a.startsAt);
      m.set(k, [...(m.get(k) ?? []), a]);
    }
    return m;
  }, [appts]);

  return (
    <div className="grid min-w-[640px] grid-cols-7">
      {WEEKDAY_SHORT.map((d) => (
        <div key={d} className="border-b px-2 py-1 text-xs font-medium text-muted-foreground uppercase">
          {d}
        </div>
      ))}
      {days.map((d) => {
        const list = byDay.get(d) ?? [];
        const closed = Boolean(holidays[d]) || (hours[isoWeekday(d)] ?? []).length === 0;
        return (
          <div
            key={d}
            className={cn(
              "group relative min-h-28 border-r border-b p-1",
              d.slice(0, 7) !== month && "bg-muted/30 text-muted-foreground",
              closed && "bg-muted/50",
            )}
            onDoubleClick={() => !closed && onNew(d)}
          >
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => onDay(d)}
                className={cn(
                  "flex size-6 items-center justify-center rounded-full text-xs hover:bg-accent",
                  d === today && "bg-primary text-primary-foreground hover:bg-primary/90",
                )}
              >
                {Number(d.slice(8))}
              </button>
              {holidays[d] && <span className="truncate text-[10px] text-muted-foreground">{holidays[d]}</span>}
            </div>
            <div className="mt-1 space-y-0.5">
              {list.slice(0, 3).map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => onEdit(a)}
                  className={cn("flex w-full items-center gap-1 truncate rounded border px-1 text-left text-[11px] leading-5", STATUS_STYLE[a.status])}
                >
                  {a.origin === "IA" && <Bot className="size-3 shrink-0" aria-label="Creada por la IA" />}
                  <span className="tabular-nums">{fmt(a.startsAt, "HH:mm")}</span>
                  <span className="truncate">{a.contactName}</span>
                </button>
              ))}
              {list.length > 3 && (
                <button type="button" onClick={() => onDay(d)} className="px-1 text-[11px] text-muted-foreground hover:underline">
                  +{list.length - 3} más
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ───────────────────────── Semana y día ─────────────────────────

function TimeGrid({
  days,
  appts,
  hours,
  holidays,
  onNew,
  onEdit,
  onMove,
  onDay,
}: {
  days: string[];
  appts: CalAppt[];
  hours: Record<number, [string, string][]>;
  holidays: Record<string, string>;
  onNew: (d: string, t: string) => void;
  onEdit: (a: CalAppt) => void;
  onMove: (a: CalAppt, startsAt: Date) => void;
  onDay: (d: string) => void;
}) {
  // Rango visible: de la primera apertura a la última hora de cierre (mín. 8–20)
  const all = Object.values(hours).flat();
  const startMin = Math.min(8 * 60, ...all.map(([a]) => Math.floor(toMin(a) / 60) * 60));
  const endMin = Math.max(20 * 60, ...all.map(([, b]) => Math.ceil(toMin(b) / 60) * 60));
  const height = (endMin - startMin) * PX_PER_MIN;
  const today = dayKey();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  );

  const onDragEnd = (e: DragEndEvent) => {
    lastDragEnd = Date.now();
    const a = appts.find((x) => x.id === e.active.id);
    if (!a || !e.over) return;
    const targetDay = String(e.over.id);
    const oldMin = toMin(fmt(a.startsAt, "HH:mm"));
    const deltaMin = Math.round(e.delta.y / PX_PER_MIN / 15) * 15;
    const newMin = Math.max(startMin, Math.min(endMin - 15, oldMin + deltaMin));
    onMove(a, fromMadrid(targetDay, toHHMM(newMin)));
  };

  return (
    <DndContext id="calendario" sensors={sensors} onDragEnd={onDragEnd}>
      <div className={cn("flex", days.length > 1 && "min-w-[760px]")}>
        {/* Horas */}
        <div className="sticky left-0 z-20 w-14 shrink-0 bg-background">
          <div className="sticky top-0 z-10 h-12 border-b bg-background" />
          <div className="relative" style={{ height }}>
            {Array.from({ length: (endMin - startMin) / 60 }, (_, i) => (
              <div key={i} className="absolute right-2 -translate-y-1/2 text-[11px] text-muted-foreground tabular-nums" style={{ top: i * 60 * PX_PER_MIN }}>
                {i === 0 ? "" : toHHMM(startMin + i * 60)}
              </div>
            ))}
          </div>
        </div>
        {days.map((d) => (
          <DayColumn
            key={d}
            day={d}
            isToday={d === today}
            appts={appts.filter((a) => dayKey(a.startsAt) === d)}
            ranges={holidays[d] ? [] : (hours[isoWeekday(d)] ?? [])}
            holiday={holidays[d]}
            startMin={startMin}
            endMin={endMin}
            onNew={onNew}
            onEdit={onEdit}
            onDay={days.length > 1 ? onDay : undefined}
          />
        ))}
      </div>
    </DndContext>
  );
}

function DayColumn({
  day,
  isToday,
  appts,
  ranges,
  holiday,
  startMin,
  endMin,
  onNew,
  onEdit,
  onDay,
}: {
  day: string;
  isToday: boolean;
  appts: CalAppt[];
  ranges: [string, string][];
  holiday?: string;
  startMin: number;
  endMin: number;
  onNew: (d: string, t: string) => void;
  onEdit: (a: CalAppt) => void;
  onDay?: (d: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: day });
  const height = (endMin - startMin) * PX_PER_MIN;
  const date = fromMadrid(day, "12:00");

  // Huecos cerrados para sombrear
  const closed: [number, number][] = [];
  let cursor = startMin;
  for (const [a, b] of [...ranges].sort()) {
    if (toMin(a) > cursor) closed.push([cursor, toMin(a)]);
    cursor = Math.max(cursor, toMin(b));
  }
  if (cursor < endMin) closed.push([cursor, endMin]);

  const layout = useMemo(() => layoutLanes(appts), [appts]);

  return (
    <div className="min-w-0 flex-1 border-l">
      <div className={cn("sticky top-0 z-10 flex h-12 flex-col items-center justify-center border-b bg-background text-xs", isToday && "text-primary")}>
        <button type="button" disabled={!onDay} onClick={() => onDay?.(day)} className="flex flex-col items-center enabled:hover:underline">
          <span className="uppercase">{format(madrid(date), "EEE", { locale: es })}</span>
          <span className={cn("text-base font-semibold", isToday && "rounded-full bg-primary px-2 text-primary-foreground")}>{format(madrid(date), "d")}</span>
        </button>
        {holiday && <span className="truncate px-1 text-[10px] text-muted-foreground">{holiday}</span>}
      </div>
      <div
        ref={setNodeRef}
        className={cn("relative", isOver && "bg-primary/5")}
        style={{ height }}
        onClick={(e) => {
          if (e.target !== e.currentTarget) return;
          const y = e.nativeEvent.offsetY;
          const min = startMin + Math.floor(y / PX_PER_MIN / 30) * 30;
          onNew(day, toHHMM(min));
        }}
      >
        {/* Líneas de hora y media hora */}
        {Array.from({ length: (endMin - startMin) / 30 }, (_, i) => (
          <div
            key={i}
            className={cn("pointer-events-none absolute inset-x-0 border-t", i % 2 ? "border-dashed border-border/50" : "border-border")}
            style={{ top: i * 30 * PX_PER_MIN }}
          />
        ))}
        {closed.map(([a, b]) => (
          <div
            key={a}
            className="pointer-events-none absolute inset-x-0 bg-[repeating-linear-gradient(135deg,transparent,transparent_6px,var(--color-muted)_6px,var(--color-muted)_12px)] opacity-70"
            style={{ top: (a - startMin) * PX_PER_MIN, height: (b - a) * PX_PER_MIN }}
          />
        ))}
        {isToday && <NowLine startMin={startMin} endMin={endMin} />}
        {appts.map((a) => {
          const l = layout.get(a.id) ?? { lane: 0, lanes: 1 };
          const top = (toMin(fmt(a.startsAt, "HH:mm")) - startMin) * PX_PER_MIN;
          const h = Math.max(a.durationMinutes * PX_PER_MIN - 2, SLOT_PX - 2);
          return (
            <ApptBlock
              key={a.id}
              appt={a}
              style={{ top, height: h, left: `calc(${(l.lane / l.lanes) * 100}% + 2px)`, width: `calc(${100 / l.lanes}% - 4px)` }}
              onEdit={onEdit}
            />
          );
        })}
      </div>
    </div>
  );
}

function NowLine({ startMin, endMin }: { startMin: number; endMin: number }) {
  const [now] = useState(() => toMin(fmt(new Date(), "HH:mm")));
  if (now < startMin || now > endMin) return null;
  return <div className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-rose-500" style={{ top: (now - startMin) * PX_PER_MIN }} />;
}

function ApptBlock({ appt, style, onEdit }: { appt: CalAppt; style: React.CSSProperties; onEdit: (a: CalAppt) => void }) {
  const locked = appt.status === "ENTREGADO" || appt.status === "CANCELADA" || appt.status === "NO_PRESENTADO";
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: appt.id, disabled: locked });
  const end = addMinutes(new Date(appt.startsAt), appt.durationMinutes);
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...attributes}
      {...listeners}
      onClick={() => {
        if (Date.now() - lastDragEnd > 250) onEdit(appt);
      }}
      title={`${appt.contactName} · ${appt.serviceName ?? "Sin servicio"} · ${APPOINTMENT_STATUS_LABEL[appt.status]}`}
      className={cn(
        "absolute z-[5] overflow-hidden rounded-md border px-1.5 py-0.5 text-left text-[11px] leading-tight shadow-xs",
        STATUS_STYLE[appt.status],
        !locked && "cursor-grab active:cursor-grabbing",
        isDragging && "z-30 opacity-80 shadow-lg",
      )}
      style={{ ...style, transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined }}
    >
      <div className="flex items-center gap-1 font-medium">
        {appt.origin === "IA" && (
          <span className="rounded bg-indigo-600 px-1 text-[9px] font-semibold text-white" title="Creada por la IA">
            IA
          </span>
        )}
        <span className="truncate">{appt.contactName}</span>
      </div>
      <div className="truncate opacity-80">
        {fmt(appt.startsAt, "HH:mm")}–{fmt(end, "HH:mm")} · {appt.serviceName ?? "Sin servicio"}
      </div>
      {appt.vehicle && <div className="truncate font-mono opacity-70">{formatPlate(appt.vehicle.plate)}</div>}
      {appt.assigneeName && <div className="truncate opacity-70">{appt.assigneeName}</div>}
    </button>
  );
}

/** Reparte en carriles las citas que se solapan. */
function layoutLanes(appts: CalAppt[]) {
  const sorted = [...appts].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const result = new Map<string, { lane: number; lanes: number }>();
  let cluster: { id: string; end: number; lane: number }[] = [];
  let clusterEnd = 0;
  const flush = () => {
    const lanes = Math.max(1, ...cluster.map((c) => c.lane + 1));
    for (const c of cluster) result.set(c.id, { lane: c.lane, lanes });
    cluster = [];
  };
  for (const a of sorted) {
    const s = new Date(a.startsAt).getTime();
    const e = s + a.durationMinutes * 60_000;
    if (cluster.length && s >= clusterEnd) flush();
    const used = new Set(cluster.filter((c) => c.end > s).map((c) => c.lane));
    let lane = 0;
    while (used.has(lane)) lane++;
    cluster.push({ id: a.id, end: e, lane });
    clusterEnd = Math.max(clusterEnd, e);
  }
  flush();
  return result;
}
