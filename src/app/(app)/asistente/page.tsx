import type { Metadata } from "next";
import { requireAdmin } from "@/lib/session";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { ComingSoon } from "@/components/app/coming-soon";

export const metadata: Metadata = { title: "Asistente de IA" };

export default async function Page() {
  await requireAdmin();
  return (
    <>
      <PageHeader title="Asistente de IA" description="Configuración de WhatsApp y del asistente" />
      <PageBody>
        <ComingSoon
          phase={4}
          items={[
            "Conexión de WhatsApp (fase 3)",
            "Modelo, personalidad, instrucciones, servicios, horario, conocimiento y prueba del asistente",
          ]}
        />
      </PageBody>
    </>
  );
}
