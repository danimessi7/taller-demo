import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MessageCircle, Trash2 } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { fmt } from "@/lib/dates";
import { formatPhone, formatPlate } from "@/lib/format";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardAction } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getAppointmentOptions } from "@/server/options";
import { ContactForm, DeleteVehicleButton, VehicleDialog } from "../contact-dialogs";
import { ContactAppointments } from "./contact-appointments";
import { LeadStageSelect } from "./lead-stage-select";
import { DeleteContactButton } from "./delete-contact";

export async function generateMetadata({ params }: PageProps<"/contactos/[id]">): Promise<Metadata> {
  const { id } = await params;
  const c = await prisma.contact.findUnique({ where: { id }, select: { name: true, phone: true } });
  return { title: c?.name || formatPhone(c?.phone) || "Contacto" };
}

export default async function ContactPage({ params }: PageProps<"/contactos/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const contact = await prisma.contact.findUnique({
    where: { id },
    include: {
      vehicles: { orderBy: { createdAt: "asc" } },
      lead: { include: { owner: { select: { name: true } } } },
      conversation: { select: { id: true, status: true, lastMessageAt: true } },
      appointments: {
        orderBy: { startsAt: "desc" },
        include: { service: { select: { name: true } }, vehicle: { select: { plate: true } }, assignee: { select: { name: true } } },
      },
    },
  });
  if (!contact) notFound();
  const options = await getAppointmentOptions();
  const title = contact.name || formatPhone(contact.phone) || "Sin nombre";

  return (
    <>
      <PageHeader
        title={title}
        description={[
          formatPhone(contact.phone),
          contact.source === "WHATSAPP" ? "Llegó por WhatsApp" : "Alta manual",
          contact.waName && contact.waName !== contact.name ? `En WhatsApp: ${contact.waName}` : null,
        ].filter(Boolean).join(" · ")}
        actions={
          <>
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <Link href="/contactos">
                <ArrowLeft /> Contactos
              </Link>
            </Button>
            {contact.conversation && (
              <Button asChild variant="outline" size="sm">
                <Link href={`/bandeja?c=${contact.conversation.id}`}>
                  <MessageCircle /> <span className="hidden sm:inline">Conversación</span>
                </Link>
              </Button>
            )}
            {user.role === "ADMIN" && (
              <DeleteContactButton id={contact.id} name={title}>
                <Button variant="ghost" size="icon" aria-label="Eliminar contacto">
                  <Trash2 />
                </Button>
              </DeleteContactButton>
            )}
          </>
        }
      />
      <PageBody>
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle>Datos</CardTitle>
              </CardHeader>
              <CardContent>
                <ContactForm
                  contact={{
                    id: contact.id,
                    name: contact.name ?? "",
                    phone: contact.phone ? formatPhone(contact.phone) : "",
                    email: contact.email ?? "",
                    tags: contact.tags.split(",").filter(Boolean).join(", "),
                    notes: contact.notes ?? "",
                  }}
                />
              </CardContent>
            </Card>
            <ContactAppointments
              contactId={contact.id}
              options={options}
              appointments={contact.appointments.map((a) => ({
                id: a.id,
                startsAt: a.startsAt.toISOString(),
                durationMinutes: a.durationMinutes,
                status: a.status,
                origin: a.origin,
                notes: a.notes,
                serviceId: a.serviceId,
                serviceName: a.service?.name ?? null,
                vehicleId: a.vehicleId,
                plate: a.vehicle?.plate ?? null,
                assigneeId: a.assigneeId,
                assigneeName: a.assignee?.name ?? null,
              }))}
            />
          </div>
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Vehículos</CardTitle>
                <CardAction>
                  <VehicleDialog contactId={contact.id} />
                </CardAction>
              </CardHeader>
              <CardContent className="space-y-2">
                {contact.vehicles.length === 0 && <p className="text-sm text-muted-foreground">Sin vehículos.</p>}
                {contact.vehicles.map((v) => (
                  <div key={v.id} className="flex items-center gap-2 rounded-md border p-2">
                    <div className="min-w-0 flex-1">
                      <div className="font-mono text-sm font-medium">{formatPlate(v.plate)}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {[v.make, v.model, v.year].filter(Boolean).join(" ")}
                        {v.mileage ? ` · ${v.mileage.toLocaleString("es-ES")} km` : ""}
                      </div>
                    </div>
                    <VehicleDialog contactId={contact.id} vehicle={v} />
                    <DeleteVehicleButton id={v.id} plate={v.plate} />
                  </div>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Potencial</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <LeadStageSelect contactId={contact.id} stage={contact.lead?.stage ?? null} />
                {contact.lead && (
                  <dl className="grid grid-cols-2 gap-1 text-muted-foreground">
                    <dt>Interés</dt>
                    <dd className="text-foreground">{contact.lead.serviceInterest || "—"}</dd>
                    <dt>Responsable</dt>
                    <dd className="text-foreground">{contact.lead.owner?.name || "—"}</dd>
                    <dt>Última actividad</dt>
                    <dd className="text-foreground">{fmt(contact.lead.lastActivityAt, "d MMM, HH:mm")}</dd>
                  </dl>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-1 text-xs text-muted-foreground">
                <p>Alta: {fmt(contact.createdAt, "d MMM yyyy")}</p>
                {contact.waLid && (
                  <p>
                    WhatsApp LID: <Badge variant="outline" className="font-mono">{contact.waLid}</Badge>
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </PageBody>
    </>
  );
}
