"use client";

import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  CalendarPlus,
  Check,
  CheckCheck,
  Inbox,
  Loader2,
  PanelRight,
  RotateCcw,
  Search,
  Send,
  StickyNote,
  UserPlus,
  WifiOff,
  UserRound,
  BellRing,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { AppointmentDialog, type ApptOptions, type ApptValues } from "@/components/app/appointment-dialog";
import { AiBadge, StatusBadge } from "@/components/app/status-badge";
import { initials } from "@/components/app/app-sidebar";
import { useLiveEvents } from "@/hooks/use-live-events";
import { dayKey, fmt } from "@/lib/dates";
import { formatPhone, formatPlate, parseTags } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AppointmentOrigin, AppointmentStatus, ConversationStatus, LeadStage, MessageAuthor, MessageStatus, MessageType } from "@/generated/prisma/enums";
import { LeadStageSelect } from "@/app/(app)/contactos/[id]/lead-stage-select";
import {
  addNote,
  assignConversation,
  clearAttention,
  markConversationRead,
  sendReply,
  setConversationAi,
  setConversationResolved,
} from "./actions";

export type InboxFilter = "mias" | "sin_asignar" | "todas" | "ia" | "atencion" | "resueltas";

const FILTER_LABEL: Record<InboxFilter, string> = {
  mias: "Mías",
  sin_asignar: "Sin asignar",
  todas: "Todas",
  ia: "Con IA activa",
  atencion: "Necesitan atención",
  resueltas: "Resueltas",
};

export type ConvItem = {
  id: string;
  name: string | null;
  phone: string | null;
  preview: string | null;
  lastMessageAt: string | null;
  unread: number;
  aiEnabled: boolean;
  needsAttention: boolean;
  status: ConversationStatus;
  assignee: { id: string; name: string } | null;
};

type TimelineItem =
  | { kind: "message"; id: string; at: string; author: MessageAuthor; authorName: string | null; type: MessageType; body: string; status: MessageStatus }
  | { kind: "note"; id: string; at: string; authorName: string | null; body: string };

export type OpenConversation = {
  id: string;
  status: ConversationStatus;
  aiEnabled: boolean;
  needsAttention: boolean;
  attentionReason: string | null;
  unread: number;
  assignee: { id: string; name: string } | null;
  timeline: TimelineItem[];
  contact: {
    id: string;
    name: string | null;
    phone: string | null;
    waName: string | null;
    email: string | null;
    tags: string;
    notes: string | null;
    leadStage: LeadStage | null;
    vehicles: { id: string; plate: string; make: string | null; model: string | null; year: number | null; mileage: number | null }[];
    appointments: { id: string; startsAt: string; status: AppointmentStatus; origin: AppointmentOrigin; serviceName: string | null }[];
  };
};

type Props = {
  me: { id: string; role: "ADMIN" | "EMPLEADO" };
  filter: InboxFilter;
  q: string;
  counts: Record<InboxFilter, number>;
  unreadTotal: number;
  items: ConvItem[];
  open: OpenConversation | null;
  staff: { id: string; name: string }[];
  options: ApptOptions | null;
  waStatus: "DESCONECTADO" | "ESPERANDO_QR" | "CONECTADO";
};

function displayName(c: { name: string | null; phone: string | null }) {
  return c.name || formatPhone(c.phone) || "Sin nombre";
}

function shortTime(iso: string | null) {
  if (!iso) return "";
  return dayKey(iso) === dayKey() ? fmt(iso, "HH:mm") : fmt(iso, "d MMM");
}

export function InboxView(props: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [, startRefresh] = useTransition();
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Tiempo real: cualquier cambio en conversaciones refresca los datos del servidor
  useLiveEvents(
    (e) => {
      if (e.type === "conversation" && e.read) return;
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      refreshTimer.current = setTimeout(() => startRefresh(() => router.refresh()), 250);
    },
    ["message", "conversation", "appointment", "lead", "contact", "whatsapp"],
  );

  const href = (next: Partial<{ f: InboxFilter; q: string; c: string | null }>) => {
    const params = new URLSearchParams();
    const f = next.f ?? props.filter;
    const q = next.q ?? props.q;
    const c = next.c === undefined ? props.open?.id : next.c;
    if (f !== "todas") params.set("f", f);
    if (q) params.set("q", q);
    if (c) params.set("c", c);
    const s = params.toString();
    return s ? `${pathname}?${s}` : pathname;
  };

  return (
    <div className="flex h-svh min-h-0">
      {/* Columna 1: lista */}
      <aside className={cn("flex w-full min-w-0 flex-col border-r md:w-80 lg:w-96", props.open && "hidden md:flex")}>
        <ListHeader {...props} href={href} />
        <div className="min-h-0 flex-1 overflow-y-auto">
          {props.items.length === 0 && (
            <div className="flex flex-col items-center gap-2 p-8 text-center text-sm text-muted-foreground">
              <Inbox className="size-8" />
              No hay conversaciones en «{FILTER_LABEL[props.filter]}».
            </div>
          )}
          {props.items.map((c) => (
            <Link
              key={c.id}
              href={href({ c: c.id })}
              scroll={false}
              className={cn(
                "flex gap-3 border-b px-3 py-3 hover:bg-muted/50",
                props.open?.id === c.id && "bg-accent",
              )}
            >
              <Avatar className="size-10">
                <AvatarFallback>{c.name ? initials(c.name) : <UserRound className="size-4" />}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className={cn("truncate text-sm", c.unread ? "font-semibold" : "font-medium")}>{displayName(c)}</span>
                  <span className="ml-auto shrink-0 text-xs text-muted-foreground">{shortTime(c.lastMessageAt)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={cn("truncate text-xs", c.unread ? "text-foreground" : "text-muted-foreground")}>{c.preview}</span>
                  {c.unread > 0 && (
                    <span className="ml-auto flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-medium text-primary-foreground">
                      {c.unread}
                    </span>
                  )}
                </div>
                <div className="mt-1 flex items-center gap-1.5">
                  {c.needsAttention && (
                    <Badge variant="outline" className="gap-1 border-rose-200 bg-rose-50 px-1.5 py-0 text-[10px] text-rose-700">
                      <AlertTriangle className="size-3" /> Atención
                    </Badge>
                  )}
                  {c.aiEnabled && c.status === "ABIERTA" && <AiBadge className="px-1.5 py-0 text-[10px]" />}
                  <span className="ml-auto truncate text-[11px] text-muted-foreground">
                    {c.assignee ? c.assignee.name.split(" ")[0] : "Sin asignar"}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </aside>

      {/* Columnas 2 y 3 */}
      {props.open ? (
        <ConversationPane key={props.open.id} {...props} open={props.open} backHref={href({ c: null })} />
      ) : (
        <div className="hidden flex-1 flex-col items-center justify-center gap-2 text-sm text-muted-foreground md:flex">
          <Inbox className="size-10" />
          Elige una conversación
          {props.waStatus !== "CONECTADO" && <WaWarning admin={props.me.role === "ADMIN"} />}
        </div>
      )}
    </div>
  );
}

function WaWarning({ admin }: { admin: boolean }) {
  return (
    <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
      <WifiOff className="size-4" />
      WhatsApp no está conectado.
      {admin && (
        <Link href="/asistente" className="underline">
          Conectar
        </Link>
      )}
    </div>
  );
}

function ListHeader({ filter, q, counts, unreadTotal, href }: Props & { href: (n: Partial<{ f: InboxFilter; q: string; c: string | null }>) => string }) {
  const router = useRouter();
  const [text, setText] = useState(q);
  useEffect(() => {
    if (text === q) return;
    const t = setTimeout(() => router.replace(href({ q: text, c: null })), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  return (
    <div className="space-y-2 border-b p-3">
      <div className="flex items-center gap-2">
        <SidebarTrigger className="-ml-1" />
        <h1 className="text-base font-semibold">Bandeja</h1>
        {unreadTotal > 0 && (
          <Badge className="ml-1" aria-label={`${unreadTotal} mensajes sin leer`}>
            {unreadTotal} sin leer
          </Badge>
        )}
      </div>
      <div className="relative">
        <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Nombre, teléfono o matrícula" className="pl-8" aria-label="Buscar conversaciones" />
      </div>
      <div className="-mx-1 flex flex-wrap gap-1">
        {(Object.keys(FILTER_LABEL) as InboxFilter[]).map((f) => (
          <Link
            key={f}
            href={href({ f, c: null })}
            className={cn(
              "rounded-full border px-2.5 py-1 text-xs whitespace-nowrap",
              f === filter ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
            )}
          >
            {FILTER_LABEL[f]} <span className="opacity-70">{counts[f]}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}

function ConversationPane(props: Props & { open: OpenConversation; backHref: string }) {
  const { open, me } = props;
  const [, start] = useTransition();
  const [sheet, setSheet] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const run = (fn: () => Promise<{ ok: boolean; message?: string; error?: string } | void>) =>
    start(async () => {
      const r = await fn();
      if (!r) return;
      if (r.ok) {
        if (r.message) toast.success(r.message);
      } else toast.error(r.error);
    });

  // Marca como leída al abrir y cuando llegan mensajes nuevos con la conversación abierta
  useEffect(() => {
    if (open.unread > 0) void markConversationRead(open.id);
  }, [open.id, open.unread]);

  // Baja al final cuando hay mensajes nuevos
  const count = open.timeline.length;
  useLayoutEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [count]);

  const contactName = displayName(open.contact);
  const resolved = open.status === "RESUELTA";

  return (
    <>
      <section className="flex min-w-0 flex-1 flex-col">
        <header className="space-y-2 border-b px-3 py-2">
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="icon" className="md:hidden" aria-label="Volver a la lista">
              <Link href={props.backHref}>
                <ArrowLeft />
              </Link>
            </Button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{contactName}</p>
              <p className="truncate text-xs text-muted-foreground">
                {[open.contact.name ? formatPhone(open.contact.phone) : null, open.assignee ? `La lleva ${open.assignee.name}` : "Sin asignar"]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <Button size="sm" variant={resolved ? "outline" : "default"} onClick={() => run(() => setConversationResolved(open.id, !resolved))}>
              {resolved ? <RotateCcw /> : <CheckCheck />}
              {resolved ? "Reabrir" : "Resolver"}
            </Button>
            <Button size="icon" variant="ghost" className="xl:hidden" aria-label="Ficha del contacto" onClick={() => setSheet(true)}>
              <PanelRight />
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs" title="La IA responde sola en esta conversación">
              <Bot className="size-4" />
              IA {open.aiEnabled ? "activa" : "pausada"}
              <Switch checked={open.aiEnabled} onCheckedChange={(v) => run(() => setConversationAi(open.id, v))} aria-label="IA en esta conversación" />
            </label>
            {me.role === "ADMIN" && (
              <Select value={open.assignee?.id ?? "none"} onValueChange={(v) => run(() => assignConversation(open.id, v === "none" ? null : v))}>
                <SelectTrigger size="sm" className="w-40" aria-label="Asignar conversación">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin asignar</SelectItem>
                  {props.staff.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.id === me.id ? `${u.name} (yo)` : u.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {open.assignee?.id === me.id ? (
              me.role !== "ADMIN" && (
                <Button size="sm" variant="ghost" onClick={() => run(() => assignConversation(open.id, null))}>
                  Soltar
                </Button>
              )
            ) : (
              <Button size="sm" variant="outline" onClick={() => run(() => assignConversation(open.id, me.id))}>
                <UserPlus /> Asignarme
              </Button>
            )}
          </div>
        </header>

        {open.needsAttention && (
          <div className="flex items-center gap-2 border-b border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
            <AlertTriangle className="size-4 shrink-0" />
            <span className="flex-1">Necesita atención{open.attentionReason ? `: ${open.attentionReason}` : ""}</span>
            <Button size="sm" variant="ghost" className="h-7" onClick={() => run(() => clearAttention(open.id))}>
              <Check /> Atendida
            </Button>
          </div>
        )}
        {props.waStatus !== "CONECTADO" && (
          <div className="border-b px-3 py-2">
            <WaWarning admin={me.role === "ADMIN"} />
          </div>
        )}

        <div ref={scrollRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-muted/30 px-3 py-4">
          {open.timeline.map((t, i) => {
            const prev = open.timeline[i - 1];
            const showDay = !prev || dayKey(prev.at) !== dayKey(t.at);
            return (
              <div key={`${t.kind}-${t.id}`}>
                {showDay && (
                  <div className="my-3 text-center text-[11px] text-muted-foreground">
                    <span className="rounded-full bg-background px-2 py-0.5 shadow-xs">{fmt(t.at, "EEEE d 'de' MMMM")}</span>
                  </div>
                )}
                {t.kind === "note" ? <NoteBubble item={t} /> : <MessageBubble item={t} />}
              </div>
            );
          })}
        </div>

        <Composer conversationId={open.id} aiEnabled={open.aiEnabled} disabled={props.waStatus !== "CONECTADO"} />
      </section>

      {/* Columna 3: ficha */}
      <aside className="hidden w-80 shrink-0 overflow-y-auto border-l xl:block">
        <ContactCard {...props} />
      </aside>
      <Sheet open={sheet} onOpenChange={setSheet}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-sm">
          <SheetHeader>
            <SheetTitle>{contactName}</SheetTitle>
          </SheetHeader>
          <ContactCard {...props} />
        </SheetContent>
      </Sheet>
    </>
  );
}

function MessageBubble({ item }: { item: Extract<TimelineItem, { kind: "message" }> }) {
  const outgoing = item.author !== "CLIENTE";
  const media = item.type !== "TEXTO";
  return (
    <div className={cn("flex", outgoing ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-3 py-2 text-sm shadow-xs sm:max-w-[70%]",
          item.author === "CLIENTE" && "rounded-bl-sm border bg-background",
          item.author === "IA" && "rounded-br-sm bg-indigo-600 text-white",
          item.author === "EMPLEADO" && "rounded-br-sm bg-primary text-primary-foreground",
          item.author === "SISTEMA" && "rounded-br-sm bg-slate-600 text-white",
        )}
      >
        {outgoing && (
          <p className="mb-0.5 flex items-center gap-1 text-[11px] font-medium opacity-80">
            {item.author === "IA" ? (
              <>
                <Bot className="size-3" /> Asistente IA
              </>
            ) : item.author === "SISTEMA" ? (
              <>
                <BellRing className="size-3" /> Aviso automático
              </>
            ) : (
              (item.authorName ?? "Desde el móvil del taller")
            )}
          </p>
        )}
        {media && (
          <p className={cn("text-xs italic", outgoing ? "opacity-80" : "text-muted-foreground")}>
            {item.type === "AUDIO" ? "🎤 Audio" : item.type === "IMAGEN" ? "📷 Imagen" : "Contenido no compatible"}
          </p>
        )}
        {item.body && <p className="break-words whitespace-pre-wrap">{item.body}</p>}
        <p className={cn("mt-0.5 text-right text-[10px]", outgoing ? "opacity-70" : "text-muted-foreground")}>
          {fmt(item.at, "HH:mm")}
          {item.status === "ERROR" && " · no enviado"}
        </p>
      </div>
    </div>
  );
}

function NoteBubble({ item }: { item: Extract<TimelineItem, { kind: "note" }> }) {
  return (
    <div className="mx-auto max-w-[90%] rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 sm:max-w-[75%]">
      <p className="mb-0.5 flex items-center gap-1 text-[11px] font-medium">
        <StickyNote className="size-3" /> Nota interna · {item.authorName ?? "Equipo"} · {fmt(item.at, "HH:mm")}
      </p>
      <p className="break-words whitespace-pre-wrap">{item.body}</p>
    </div>
  );
}

function Composer({ conversationId, aiEnabled, disabled }: { conversationId: string; aiEnabled: boolean; disabled: boolean }) {
  const [mode, setMode] = useState<"reply" | "note">("reply");
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const isNote = mode === "note";

  const submit = () => {
    const body = text.trim();
    if (!body) return;
    start(async () => {
      const r = isNote ? await addNote(conversationId, body) : await sendReply(conversationId, body);
      if (r.ok) {
        setText("");
        if (!isNote && aiEnabled) toast.info("Has respondido a mano: la IA queda pausada en esta conversación.");
      } else toast.error(r.error);
    });
  };

  return (
    <div className={cn("border-t p-2", isNote && "bg-amber-50/60")}>
      <div className="mb-1 flex gap-1">
        <Button size="sm" variant={isNote ? "ghost" : "secondary"} className="h-7" onClick={() => setMode("reply")}>
          Responder
        </Button>
        <Button size="sm" variant={isNote ? "secondary" : "ghost"} className="h-7" onClick={() => setMode("note")}>
          <StickyNote /> Nota interna
        </Button>
      </div>
      <div className="flex items-end gap-2">
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          rows={2}
          placeholder={isNote ? "Nota para el equipo (el cliente no la ve)" : disabled ? "WhatsApp no está conectado" : "Escribe una respuesta por WhatsApp"}
          disabled={!isNote && disabled}
          className="max-h-40 min-h-11 resize-none bg-background"
          aria-label={isNote ? "Nota interna" : "Respuesta"}
        />
        <Button onClick={submit} disabled={pending || !text.trim() || (!isNote && disabled)} size="icon" aria-label={isNote ? "Guardar nota" : "Enviar"}>
          {pending ? <Loader2 className="animate-spin" /> : isNote ? <StickyNote /> : <Send />}
        </Button>
      </div>
    </div>
  );
}

function ContactCard({ open, options }: Props & { open: OpenConversation }) {
  const c = open.contact;
  const [dialog, setDialog] = useState(false);
  const initial: ApptValues = { contactId: c.id, day: dayKey(), time: "09:00", vehicleId: c.vehicles[0]?.id ?? null };
  return (
    <div className="space-y-5 p-4 text-sm">
      <section className="space-y-1">
        <Link href={`/contactos/${c.id}`} className="font-semibold hover:underline">
          {displayName(c)}
        </Link>
        {!c.name && (
          <Link href={`/contactos/${c.id}`} className="block text-xs text-primary hover:underline">
            Añadir su nombre
          </Link>
        )}
        {c.name && c.phone && <p className="text-muted-foreground tabular-nums">{formatPhone(c.phone)}</p>}
        {c.waName && c.waName !== c.name && (
          <p className="truncate text-xs text-muted-foreground" title="Nombre de perfil que el cliente tiene en WhatsApp">
            En WhatsApp: {c.waName}
          </p>
        )}
        {c.email && <p className="text-muted-foreground">{c.email}</p>}
        {parseTags(c.tags).length > 0 && (
          <div className="flex flex-wrap gap-1 pt-1">
            {parseTags(c.tags).map((t) => (
              <Badge key={t} variant="secondary">
                {t}
              </Badge>
            ))}
          </div>
        )}
        {c.notes && <p className="pt-1 text-xs text-muted-foreground">{c.notes}</p>}
      </section>

      <section className="space-y-2">
        <h3 className="text-xs font-medium text-muted-foreground uppercase">Vehículos</h3>
        {c.vehicles.length === 0 && <p className="text-muted-foreground">Sin vehículos.</p>}
        {c.vehicles.map((v) => (
          <div key={v.id} className="rounded-md border p-2">
            <p className="font-mono font-medium">{formatPlate(v.plate)}</p>
            <p className="text-xs text-muted-foreground">
              {[v.make, v.model, v.year].filter(Boolean).join(" ")}
              {v.mileage ? ` · ${v.mileage.toLocaleString("es-ES")} km` : ""}
            </p>
          </div>
        ))}
      </section>

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-medium text-muted-foreground uppercase">Próximas citas</h3>
          {options && (
            <Button size="sm" variant="outline" className="h-7" onClick={() => setDialog(true)}>
              <CalendarPlus /> Nueva cita
            </Button>
          )}
        </div>
        {c.appointments.length === 0 && <p className="text-muted-foreground">No tiene citas próximas.</p>}
        {c.appointments.map((a) => (
          <div key={a.id} className="space-y-1 rounded-md border p-2">
            <p className="font-medium">{fmt(a.startsAt, "EEE d MMM, HH:mm")}</p>
            <p className="text-xs text-muted-foreground">{a.serviceName ?? "Sin servicio"}</p>
            <div className="flex gap-1">
              <StatusBadge status={a.status} />
              {a.origin === "IA" && <AiBadge />}
            </div>
          </div>
        ))}
      </section>

      <section className="space-y-2">
        <h3 className="text-xs font-medium text-muted-foreground uppercase">Potencial</h3>
        <LeadStageSelect contactId={c.id} stage={c.leadStage} />
      </section>

      {options && <AppointmentDialog open={dialog} onOpenChange={setDialog} options={options} initial={initial} lockContact />}
    </div>
  );
}
