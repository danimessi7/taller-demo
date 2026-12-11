import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { fmt } from "@/lib/dates";
import { formatPhone, formatPlate, normalizePhone, normalizePlate, parseTags } from "@/lib/format";
import { LEAD_STAGE_LABEL } from "@/lib/labels";
import type { Prisma } from "@/generated/prisma/client";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ContactFilters } from "./contact-filters";
import { NewContactDialog } from "./contact-dialogs";

export const metadata: Metadata = { title: "Contactos" };

const PAGE_SIZE = 50;

export default async function ContactosPage({ searchParams }: PageProps<"/contactos">) {
  await requireUser();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const tag = typeof sp.etiqueta === "string" ? sp.etiqueta : "";
  const origin = sp.origen === "WHATSAPP" || sp.origen === "MANUAL" ? sp.origen : "";
  const page = Math.max(1, Number(sp.pagina) || 1);

  const and: Prisma.ContactWhereInput[] = [];
  if (q) {
    const phone = normalizePhone(q);
    const plate = normalizePlate(q);
    and.push({
      OR: [
        { name: { contains: q } },
        { email: { contains: q } },
        ...(phone.length >= 3 ? [{ phone: { contains: phone.replace(/^34(?=\d{9}$)/, "") } }] : []),
        ...(plate.length >= 3 ? [{ vehicles: { some: { plate: { contains: plate } } } }] : []),
      ],
    });
  }
  if (tag) and.push({ OR: [{ tags: tag }, { tags: { startsWith: `${tag},` } }, { tags: { endsWith: `,${tag}` } }, { tags: { contains: `,${tag},` } }] });
  if (origin) and.push({ source: origin });
  const where: Prisma.ContactWhereInput = and.length ? { AND: and } : {};

  const now = new Date();
  const [contacts, total, allTags] = await Promise.all([
    prisma.contact.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        vehicles: { select: { plate: true } },
        lead: { select: { stage: true } },
        appointments: {
          where: { startsAt: { gte: now }, status: { notIn: ["CANCELADA", "ENTREGADO", "NO_PRESENTADO"] } },
          orderBy: { startsAt: "asc" },
          take: 1,
          select: { startsAt: true },
        },
      },
    }),
    prisma.contact.count({ where }),
    prisma.contact.findMany({ select: { tags: true }, where: { tags: { not: "" } } }),
  ]);
  const tags = [...new Set(allTags.flatMap((c) => parseTags(c.tags)))].sort();
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const pageHref = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (tag) params.set("etiqueta", tag);
    if (origin) params.set("origen", origin);
    params.set("pagina", String(p));
    return `/contactos?${params}`;
  };

  return (
    <>
      <PageHeader title="Contactos" description={`${total} ${total === 1 ? "contacto" : "contactos"}`} actions={<NewContactDialog />} />
      <PageBody className="space-y-4">
        <ContactFilters q={q} tag={tag} origin={origin} tags={tags} />
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead className="hidden md:table-cell">Teléfono</TableHead>
                <TableHead className="hidden sm:table-cell">Vehículos</TableHead>
                <TableHead className="hidden lg:table-cell">Etiquetas</TableHead>
                <TableHead className="hidden lg:table-cell">Potencial</TableHead>
                <TableHead className="hidden md:table-cell">Próxima cita</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {contacts.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                    No hay contactos con esos filtros.
                  </TableCell>
                </TableRow>
              )}
              {contacts.map((c) => (
                <TableRow key={c.id} className="relative">
                  <TableCell className="font-medium">
                    <Link href={`/contactos/${c.id}`} className="after:absolute after:inset-0 hover:underline">
                      {c.name || formatPhone(c.phone) || "Sin nombre"}
                    </Link>
                    <div className="text-xs font-normal text-muted-foreground md:hidden">{formatPhone(c.phone)}</div>
                  </TableCell>
                  <TableCell className="hidden tabular-nums md:table-cell">{formatPhone(c.phone)}</TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <div className="flex flex-wrap gap-1">
                      {c.vehicles.map((v) => (
                        <Badge key={v.plate} variant="outline" className="font-mono">
                          {formatPlate(v.plate)}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <div className="flex flex-wrap gap-1">
                      {parseTags(c.tags).map((t) => (
                        <Badge key={t} variant="secondary">
                          {t}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="hidden text-sm lg:table-cell">{c.lead ? LEAD_STAGE_LABEL[c.lead.stage] : ""}</TableCell>
                  <TableCell className="hidden text-sm md:table-cell">
                    {c.appointments[0] ? fmt(c.appointments[0].startsAt, "EEE d MMM, HH:mm") : ""}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
        {pages > 1 && (
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
              Página {page} de {pages}
            </span>
            <div className="flex gap-2">
              {page > 1 && <Link className="underline" href={pageHref(page - 1)}>Anterior</Link>}
              {page < pages && <Link className="underline" href={pageHref(page + 1)}>Siguiente</Link>}
            </div>
          </div>
        )}
      </PageBody>
    </>
  );
}
