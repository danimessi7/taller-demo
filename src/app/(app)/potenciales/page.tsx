import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { ComingSoon } from "@/components/app/coming-soon";

export const metadata: Metadata = { title: "Potenciales" };

export default async function Page() {
  await requireUser();
  return (
    <>
      <PageHeader title="Potenciales" description="Tablero por etapas" />
      <PageBody>
        <ComingSoon
          phase={2}
          items={[
            "Tablero con arrastrar y soltar: Nuevo, En conversación, Presupuesto enviado, Cita agendada, Ganado, Perdido",
          ]}
        />
      </PageBody>
    </>
  );
}
