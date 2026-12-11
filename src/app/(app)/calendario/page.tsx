import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { ComingSoon } from "@/components/app/coming-soon";

export const metadata: Metadata = { title: "Calendario" };

export default async function Page() {
  await requireUser();
  return (
    <>
      <PageHeader title="Calendario" description="Citas del taller" />
      <PageBody>
        <ComingSoon
          phase={2}
          items={[
            "Vistas de mes, semana y día",
            "Crear, mover y editar citas respetando horario y elevadores",
          ]}
        />
      </PageBody>
    </>
  );
}
