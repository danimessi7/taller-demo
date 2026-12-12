import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { normalizePhone, normalizePlate } from "@/lib/format";
import type { Prisma } from "@/generated/prisma/client";
import { getAppointmentOptions } from "@/server/options";
import { whatsappSnapshot } from "@/server/whatsapp/client";
import { InboxView, type InboxFilter, type ConvItem, type OpenConversation } from "./inbox-view";

export const metadata: Metadata = { title: "Bandeja de entrada" };

const FILTERS: InboxFilter[] = ["mias", "sin_asignar", "todas", "ia", "atencion", "resueltas"];

function filterWhere(f: InboxFilter, userId: string): Prisma.ConversationWhereInput {
  switch (f) {
    case "mias":
      return { status: "ABIERTA", assigneeId: userId };
    case "sin_asignar":
      return { status: "ABIERTA", assigneeId: null };
    case "ia":
      return { status: "ABIERTA", aiEnabled: true };
    case "atencion":
      return { status: "ABIERTA", needsAttention: true };
    case "resueltas":
      return { status: "RESUELTA" };
    default:
      return { status: "ABIERTA" };
  }
}

export default async function BandejaPage({ searchParams }: PageProps<"/bandeja">) {
  const user = await requireUser();
  const sp = await searchParams;
  const filter: InboxFilter = FILTERS.includes(sp.f as InboxFilter) ? (sp.f as InboxFilter) : "todas";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const openId = typeof sp.c === "string" ? sp.c : null;

  const search: Prisma.ConversationWhereInput = q
    ? {
        contact: {
          OR: [
            { name: { contains: q } },
            ...(normalizePhone(q).length >= 3 ? [{ phone: { contains: normalizePhone(q).replace(/^34(?=\d{9}$)/, "") } }] : []),
            ...(normalizePlate(q).length >= 3 ? [{ vehicles: { some: { plate: { contains: normalizePlate(q) } } } }] : []),
          ],
        },
      }
    : {};

  const [list, counts, unreadTotal] = await Promise.all([
    prisma.conversation.findMany({
      where: { AND: [filterWhere(filter, user.id), search] },
      orderBy: [{ lastMessageAt: "desc" }],
      take: 200,
      include: {
        contact: { select: { name: true, phone: true } },
        assignee: { select: { id: true, name: true } },
      },
    }),
    Promise.all(FILTERS.map((f) => prisma.conversation.count({ where: filterWhere(f, user.id) }))),
    prisma.conversation.aggregate({ _sum: { unreadCount: true }, where: { status: "ABIERTA" } }),
  ]);

  const items: ConvItem[] = list.map((c) => ({
    id: c.id,
    name: c.contact.name,
    phone: c.contact.phone,
    preview: c.lastMessagePreview,
    lastMessageAt: c.lastMessageAt?.toISOString() ?? null,
    unread: c.unreadCount,
    aiEnabled: c.aiEnabled,
    needsAttention: c.needsAttention,
    status: c.status,
    assignee: c.assignee,
  }));

  let open: OpenConversation | null = null;
  if (openId) {
    const c = await prisma.conversation.findUnique({
      where: { id: openId },
      include: {
        assignee: { select: { id: true, name: true } },
        messages: { orderBy: { createdAt: "asc" }, take: 500, include: { authorUser: { select: { name: true } } } },
        notes: { orderBy: { createdAt: "asc" }, include: { author: { select: { name: true } } } },
        contact: {
          include: {
            vehicles: { orderBy: { createdAt: "asc" } },
            lead: { select: { stage: true } },
            appointments: {
              where: { startsAt: { gte: new Date() }, status: { notIn: ["CANCELADA", "ENTREGADO", "NO_PRESENTADO"] } },
              orderBy: { startsAt: "asc" },
              include: { service: { select: { name: true } } },
            },
          },
        },
      },
    });
    if (c) {
      open = {
        id: c.id,
        status: c.status,
        aiEnabled: c.aiEnabled,
        needsAttention: c.needsAttention,
        attentionReason: c.attentionReason,
        unread: c.unreadCount,
        assignee: c.assignee,
        timeline: [
          ...c.messages.map((m) => ({
            kind: "message" as const,
            id: m.id,
            at: m.createdAt.toISOString(),
            author: m.author,
            authorName: m.authorUser?.name ?? null,
            type: m.type,
            body: m.body,
            status: m.status,
          })),
          ...c.notes.map((n) => ({
            kind: "note" as const,
            id: n.id,
            at: n.createdAt.toISOString(),
            authorName: n.author?.name ?? null,
            body: n.body,
          })),
        ].sort((a, b) => a.at.localeCompare(b.at)),
        contact: {
          id: c.contact.id,
          name: c.contact.name,
          phone: c.contact.phone,
          waName: c.contact.waName,
          email: c.contact.email,
          tags: c.contact.tags,
          notes: c.contact.notes,
          leadStage: c.contact.lead?.stage ?? null,
          vehicles: c.contact.vehicles.map((v) => ({ id: v.id, plate: v.plate, make: v.make, model: v.model, year: v.year, mileage: v.mileage })),
          appointments: c.contact.appointments.map((a) => ({
            id: a.id,
            startsAt: a.startsAt.toISOString(),
            status: a.status,
            origin: a.origin,
            serviceName: a.service?.name ?? null,
          })),
        },
      };
    }
  }

  const [staff, options] = await Promise.all([
    prisma.user.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    open ? getAppointmentOptions() : Promise.resolve(null),
  ]);

  return (
    <InboxView
      me={{ id: user.id, role: user.role }}
      filter={filter}
      q={q}
      counts={Object.fromEntries(FILTERS.map((f, i) => [f, counts[i]])) as Record<InboxFilter, number>}
      unreadTotal={unreadTotal._sum.unreadCount ?? 0}
      items={items}
      open={open}
      staff={staff}
      options={options}
      waStatus={whatsappSnapshot().status}
    />
  );
}
