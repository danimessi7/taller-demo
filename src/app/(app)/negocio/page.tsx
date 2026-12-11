import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { BusinessForm } from "./business-form";

export const metadata: Metadata = { title: "Negocio" };

export default async function NegocioPage() {
  await requireAdmin();
  const b = await prisma.business.findUniqueOrThrow({ where: { id: 1 } });
  return (
    <>
      <PageHeader title="Negocio" description="Datos del taller que ven el equipo y el asistente" />
      <PageBody className="max-w-2xl">
        <BusinessForm
          business={{
            name: b.name,
            address: b.address ?? "",
            phone: b.phone ?? "",
            email: b.email ?? "",
            hasLogo: Boolean(b.logoPath),
            version: b.updatedAt.getTime(),
          }}
        />
      </PageBody>
    </>
  );
}
