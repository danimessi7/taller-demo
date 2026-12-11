import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { ComingSoon } from "@/components/app/coming-soon";

export const metadata: Metadata = { title: "Contactos" };

export default async function Page() {
  await requireUser();
  return (
    <>
      <PageHeader title="Contactos" description="Clientes y sus vehículos" />
      <PageBody>
        <ComingSoon
          phase={2}
          items={[
            "Listado con búsqueda y filtros",
            "Ficha con vehículos, etiquetas, notas, citas y acceso a su conversación",
          ]}
        />
      </PageBody>
    </>
  );
}
