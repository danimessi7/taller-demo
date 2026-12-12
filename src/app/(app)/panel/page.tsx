import type { Metadata } from "next";
import Link from "next/link";
import { addDays } from "date-fns";
import { AlertTriangle, Bot, MessageCircle } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { dayKey, fmt, fromMadrid } from "@/lib/dates";
import { formatPhone } from "@/lib/format";
import { whatsappSnapshot } from "@/server/whatsapp/client";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/coming-soon";
import { DailyBars, type DayPoint } from "@/components/app/daily-bars";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LiveRefresh } from "./live-refresh";

export const metadata: Metadata = { title: "Panel" };

function duration(ms: number | null) {
  if (ms === null) return "—";
  const min = Math.round(ms / 60000);
  if (min < 1) return "< 1 min";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return `${h} h ${min % 60} min`;
}

export default async function PanelPage() {
  const user = await requireUser();
  const now = new Date();
  const today = dayKey(now);
  const startToday = fromMadrid(today);
  const endToday = addDays(startToday, 1);
  const start7 = addDays(startToday, -6);
  const start30 = addDays(startToday, -29);

  const [
    todayAppointments,
    upcoming,
    newLeads,
    convToday,
    convWeek,
    replies7,
    aiAppts7,
    waiting,
    firstResponses,
    inbound30,
    appts30,
    settings,
    nextToday,
  ] = await Promise.all([
    prisma.appointment.count({ where: { startsAt: { gte: startToday, lt: endToday }, status: { not: "CANCELADA" } } }),
    prisma.appointment.count({ where: { startsAt: { gte: endToday }, status: { in: ["PENDIENTE", "CONFIRMADA"] } } }),
    prisma.lead.count({ where: { stage: "NUEVO" } }),
    prisma.message.groupBy({ by: ["conversationId"], where: { direction: "ENTRANTE", createdAt: { gte: startToday } } }),
    prisma.message.groupBy({ by: ["conversationId"], where: { direction: "ENTRANTE", createdAt: { gte: start7 } } }),
    prisma.message.groupBy({ by: ["author"], where: { direction: "SALIENTE", author: { in: ["IA", "EMPLEADO"] }, createdAt: { gte: start7 } }, _count: true }),
    prisma.appointment.count({ where: { origin: "IA", createdAt: { gte: start7 } } }),
    prisma.conversation.findMany({
      where: { status: "ABIERTA", needsAttention: true },
      include: { contact: { select: { name: true, phone: true } } },
      orderBy: { lastMessageAt: "desc" },
      take: 5,
    }),
    prisma.conversation.findMany({
      where: { firstInboundAt: { gte: start30 }, firstResponseAt: { not: null } },
      select: { firstInboundAt: true, firstResponseAt: true },
    }),
    prisma.message.findMany({ where: { direction: "ENTRANTE", createdAt: { gte: start30 } }, select: { conversationId: true, createdAt: true } }),
    prisma.appointment.findMany({ where: { createdAt: { gte: start30 } }, select: { createdAt: true } }),
    prisma.aiSettings.findUnique({ where: { id: 1 } }),
    prisma.appointment.findMany({
      where: { startsAt: { gte: startToday, lt: endToday }, status: { notIn: ["CANCELADA", "NO_PRESENTADO"] } },
      include: { contact: { select: { name: true, phone: true } }, service: { select: { name: true } } },
      orderBy: { startsAt: "asc" },
      take: 8,
    }),
  ]);

  const iaReplies = replies7.find((r) => r.author === "IA")?._count ?? 0;
  const humanReplies = replies7.find((r) => r.author === "EMPLEADO")?._count ?? 0;
  const iaShare = iaReplies + humanReplies ? Math.round((iaReplies / (iaReplies + humanReplies)) * 100) : null;
  const avgFirst = firstResponses.length
    ? firstResponses.reduce((s, c) => s + (c.firstResponseAt!.getTime() - c.firstInboundAt!.getTime()), 0) / firstResponses.length
    : null;

  // Series de 30 días
  const days = Array.from({ length: 30 }, (_, i) => dayKey(addDays(start30, i)));
  const convByDay = new Map<string, Set<string>>();
  for (const m of inbound30) {
    const k = dayKey(m.createdAt);
    convByDay.set(k, (convByDay.get(k) ?? new Set()).add(m.conversationId));
  }
  const apptByDay = new Map<string, number>();
  for (const a of appts30) apptByDay.set(dayKey(a.createdAt), (apptByDay.get(dayKey(a.createdAt)) ?? 0) + 1);
  const label = (d: string) => fmt(`${d}T12:00:00`, "d MMM");
  const convSeries: DayPoint[] = days.map((d) => ({ day: d, label: label(d), value: convByDay.get(d)?.size ?? 0 }));
  const apptSeries: DayPoint[] = days.map((d) => ({ day: d, label: label(d), value: apptByDay.get(d) ?? 0 }));

  const wa = whatsappSnapshot();
  const testNumbers = (settings?.testNumbers ?? "").split(",").filter(Boolean);

  return (
    <>
      <PageHeader title={`Hola, ${user.name.split(" ")[0]}`} description={fmt(now, "EEEE d 'de' MMMM, HH:mm")} />
      <LiveRefresh />
      <PageBody className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Conversaciones hoy" value={convToday.length} hint={`${convWeek.length} en los últimos 7 días`} />
          <StatCard
            label="Respuestas de la IA (7 días)"
            value={iaShare === null ? "—" : `${iaShare} %`}
            hint={`${iaReplies} de la IA, ${humanReplies} del equipo`}
          />
          <StatCard label="Citas creadas por la IA (7 días)" value={aiAppts7} />
          <StatCard label="Primera respuesta (media 30 días)" value={duration(avgFirst)} hint={`${firstResponses.length} conversaciones`} />
          <StatCard label="Citas de hoy" value={todayAppointments} />
          <StatCard label="Próximas citas" value={upcoming} hint="Pendientes o confirmadas" />
          <StatCard label="Potenciales nuevos" value={newLeads} />
          <StatCard label="Esperan a una persona" value={waiting.length} />
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Últimos 30 días</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-6 sm:grid-cols-2">
              <DailyBars title="Conversaciones con mensajes de clientes" data={convSeries} unit={["conversación", "conversaciones"]} />
              <DailyBars title="Citas creadas" data={apptSeries} unit={["cita", "citas"]} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Estado</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center gap-2">
                <MessageCircle className="size-4 text-muted-foreground" />
                <span className="flex-1">WhatsApp</span>
                <Badge variant={wa.status === "CONECTADO" ? "default" : "secondary"} className={wa.status === "CONECTADO" ? "bg-emerald-600" : ""}>
                  {wa.status === "CONECTADO" ? "Conectado" : wa.status === "ESPERANDO_QR" ? "Esperando QR" : "Desconectado"}
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                <Bot className="size-4 text-muted-foreground" />
                <span className="flex-1">Asistente de IA</span>
                <Badge variant={settings?.enabled ? "default" : "secondary"}>{settings?.enabled ? "Activado" : "Apagado"}</Badge>
              </div>
              {settings?.enabled && testNumbers.length > 0 && (
                <p className="text-xs text-amber-700">Modo prueba: solo responde a {testNumbers.length === 1 ? "1 número" : `${testNumbers.length} números`}.</p>
              )}
              {user.role === "ADMIN" && (
                <Link href="/asistente" className="block text-xs text-primary hover:underline">
                  Configurar
                </Link>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="size-4 text-amber-600" /> Esperan a una persona
              </CardTitle>
            </CardHeader>
            <CardContent>
              {waiting.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nada pendiente.</p>
              ) : (
                <ul className="divide-y text-sm">
                  {waiting.map((c) => (
                    <li key={c.id} className="py-2">
                      <Link href={`/bandeja?c=${c.id}`} className="font-medium hover:underline">
                        {c.contact.name || formatPhone(c.contact.phone)}
                      </Link>
                      <p className="text-xs text-muted-foreground">{c.attentionReason ?? c.lastMessagePreview}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Citas de hoy</CardTitle>
            </CardHeader>
            <CardContent>
              {nextToday.length === 0 ? (
                <p className="text-sm text-muted-foreground">Hoy no hay citas.</p>
              ) : (
                <ul className="divide-y text-sm">
                  {nextToday.map((a) => (
                    <li key={a.id} className="flex gap-3 py-2">
                      <span className="w-12 shrink-0 font-medium tabular-nums">{fmt(a.startsAt, "HH:mm")}</span>
                      <span className="min-w-0 flex-1 truncate">
                        {a.contact.name || formatPhone(a.contact.phone)}
                        <span className="text-muted-foreground"> · {a.service?.name ?? "Sin servicio"}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <Link href="/calendario?vista=dia" className="mt-2 block text-xs text-primary hover:underline">
                Ver calendario
              </Link>
            </CardContent>
          </Card>
        </div>
      </PageBody>
    </>
  );
}
