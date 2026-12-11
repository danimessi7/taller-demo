import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { dayKey, fmt, fromMadrid } from "@/lib/dates";
import { addDays } from "date-fns";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { ComingSoon, StatCard } from "@/components/app/coming-soon";

export const metadata: Metadata = { title: "Panel" };

export default async function PanelPage() {
  const user = await requireUser();
  const today = dayKey();
  const start = fromMadrid(today);
  const end = addDays(start, 1);
  const [todayAppointments, upcoming, contacts, newLeads] = await Promise.all([
    prisma.appointment.count({ where: { startsAt: { gte: start, lt: end }, status: { not: "CANCELADA" } } }),
    prisma.appointment.count({ where: { startsAt: { gte: end }, status: { not: "CANCELADA" } } }),
    prisma.contact.count(),
    prisma.lead.count({ where: { stage: "NUEVO" } }),
  ]);

  return (
    <>
      <PageHeader title={`Hola, ${user.name.split(" ")[0]}`} description={fmt(new Date(), "EEEE d 'de' MMMM, HH:mm")} />
      <PageBody className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Citas de hoy" value={todayAppointments} />
          <StatCard label="Próximas citas" value={upcoming} />
          <StatCard label="Contactos" value={contacts} />
          <StatCard label="Potenciales nuevos" value={newLeads} />
        </div>
        <ComingSoon
          phase={5}
          items={[
            "Conversaciones de hoy y de la semana, porcentaje atendido por la IA",
            "Citas creadas por la IA, tiempo medio de primera respuesta y conversaciones que esperan a una persona",
            "Estado de WhatsApp y de la IA",
            "Gráfico de conversaciones y citas de los últimos 30 días",
          ]}
        />
      </PageBody>
    </>
  );
}
