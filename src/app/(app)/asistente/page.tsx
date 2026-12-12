import type { Metadata } from "next";
import { requireAdmin } from "@/lib/session";
import { whatsappSnapshot } from "@/server/whatsapp/client";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { ComingSoon } from "@/components/app/coming-soon";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WhatsAppConnection } from "./whatsapp-connection";

export const metadata: Metadata = { title: "Asistente de IA" };

const TABS = [
  { value: "conexion", label: "Conexión de WhatsApp" },
  { value: "modelo", label: "Modelo" },
  { value: "personalidad", label: "Personalidad" },
  { value: "instrucciones", label: "Instrucciones" },
  { value: "servicios", label: "Servicios" },
  { value: "horario", label: "Horario y capacidad" },
  { value: "conocimiento", label: "Conocimiento" },
  { value: "probar", label: "Probar asistente" },
  { value: "registro", label: "Registro" },
];

export default async function AsistentePage({ searchParams }: PageProps<"/asistente">) {
  await requireAdmin();
  const { tab } = await searchParams;
  const current = typeof tab === "string" && TABS.some((t) => t.value === tab) ? tab : "conexion";

  return (
    <>
      <PageHeader title="Asistente de IA" description="WhatsApp y configuración del asistente" />
      <PageBody>
        <Tabs defaultValue={current} className="gap-4">
          <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
            <TabsList>
              {TABS.map((t) => (
                <TabsTrigger key={t.value} value={t.value}>
                  {t.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          <TabsContent value="conexion" className="max-w-2xl">
            <WhatsAppConnection initial={whatsappSnapshot()} />
          </TabsContent>
          {TABS.slice(1).map((t) => (
            <TabsContent key={t.value} value={t.value}>
              <ComingSoon phase={4} items={[`Pestaña «${t.label}»`]} />
            </TabsContent>
          ))}
        </Tabs>
      </PageBody>
    </>
  );
}
