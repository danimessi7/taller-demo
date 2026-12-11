import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { ComingSoon } from "@/components/app/coming-soon";

export const metadata: Metadata = { title: "Bandeja de entrada" };

export default async function Page() {
  await requireUser();
  return (
    <>
      <PageHeader title="Bandeja de entrada" description="Conversaciones de WhatsApp del equipo" />
      <PageBody>
        <ComingSoon
          phase={3}
          items={[
            "Lista de conversaciones, conversación abierta y ficha del contacto",
            "Filtros: Mías, Sin asignar, Todas, Con IA activa, Necesitan atención, Resueltas",
            "Asignación, interruptor de IA, notas internas y respuesta manual en tiempo real",
          ]}
        />
      </PageBody>
    </>
  );
}
