import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { LeadBoard, type BoardLead } from "./lead-board";

export const metadata: Metadata = { title: "Potenciales" };

export default async function PotencialesPage() {
  await requireUser();
  const [leads, staff, freeContacts] = await Promise.all([
    prisma.lead.findMany({
      orderBy: [{ position: "asc" }, { lastActivityAt: "desc" }],
      include: {
        contact: { select: { id: true, name: true, phone: true } },
        owner: { select: { id: true, name: true } },
      },
    }),
    prisma.user.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.contact.findMany({ where: { lead: null }, orderBy: { name: "asc" }, select: { id: true, name: true, phone: true } }),
  ]);
  const board: BoardLead[] = leads.map((l) => ({
    id: l.id,
    stage: l.stage,
    contactId: l.contact.id,
    contactName: l.contact.name,
    phone: l.contact.phone,
    serviceInterest: l.serviceInterest,
    estimatedValue: l.estimatedValue ? Number(l.estimatedValue) : null,
    ownerId: l.owner?.id ?? null,
    ownerName: l.owner?.name ?? null,
    lastActivityAt: l.lastActivityAt.toISOString(),
  }));
  const total = board.filter((l) => l.stage !== "PERDIDO" && l.stage !== "GANADO").reduce((s, l) => s + (l.estimatedValue ?? 0), 0);

  return (
    <div className="flex h-svh min-h-0 flex-col">
      <PageHeader
        title="Potenciales"
        description={`${board.length} potenciales · ${total.toLocaleString("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 })} en curso`}
      />
      <LeadBoard initial={board} staff={staff} freeContacts={freeContacts} />
    </div>
  );
}
