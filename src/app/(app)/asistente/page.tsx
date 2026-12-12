import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { dayKey, fmt } from "@/lib/dates";
import { formatPhone } from "@/lib/format";
import { hasApiKey } from "@/server/ai/openrouter";
import { whatsappSnapshot } from "@/server/whatsapp/client";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WhatsAppConnection } from "./whatsapp-connection";
import { ModelSettings } from "./model-settings";
import { TextSettings } from "./text-settings";
import { ServicesSettings } from "./services-settings";
import { HoursSettings } from "./hours-settings";
import { FaqSettings } from "./faq-settings";
import { TestChat } from "./test-chat";
import { AiLog } from "./ai-log";
import { NoticesSettings } from "./notices-settings";
import { TEMPLATE_VARS } from "@/server/notices";

export const metadata: Metadata = { title: "Asistente de IA" };

const TABS = [
  { value: "conexion", label: "Conexión de WhatsApp" },
  { value: "modelo", label: "Modelo" },
  { value: "personalidad", label: "Personalidad" },
  { value: "instrucciones", label: "Instrucciones" },
  { value: "servicios", label: "Servicios" },
  { value: "horario", label: "Horario y capacidad" },
  { value: "conocimiento", label: "Conocimiento" },
  { value: "avisos", label: "Avisos" },
  { value: "probar", label: "Probar asistente" },
  { value: "registro", label: "Registro" },
];

export default async function AsistentePage({ searchParams }: PageProps<"/asistente">) {
  await requireAdmin();
  const { tab } = await searchParams;
  const current = typeof tab === "string" && TABS.some((t) => t.value === tab) ? tab : "conexion";

  const [settings, services, hours, holidays, faqs, logs] = await Promise.all([
    prisma.aiSettings.findUniqueOrThrow({ where: { id: 1 } }),
    prisma.service.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    prisma.businessHours.findMany({ orderBy: { weekday: "asc" } }),
    prisma.holiday.findMany({ where: { date: { gte: dayKey() } }, orderBy: { date: "asc" } }),
    prisma.faq.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.aiLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { conversation: { select: { contact: { select: { name: true, phone: true } } } } },
    }),
  ]);
  const byDay = new Map(hours.map((h) => [h.weekday, h]));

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
          <TabsContent value="modelo" className="max-w-2xl">
            <ModelSettings
              hasKey={hasApiKey()}
              settings={{
                enabled: settings.enabled,
                model: settings.model,
                temperature: settings.temperature,
                replyDelaySeconds: settings.replyDelaySeconds,
                testNumbers: settings.testNumbers,
              }}
            />
          </TabsContent>
          <TabsContent value="personalidad" className="max-w-3xl">
            <TextSettings
              title="Personalidad"
              description="Cómo se presenta y cómo habla el asistente."
              fields={[
                { name: "assistantName", label: "Nombre del asistente", value: settings.assistantName },
                { name: "tone", label: "Tono", value: settings.tone, placeholder: "Cercano y profesional, tuteando al cliente" },
                {
                  name: "systemPrompt",
                  label: "Personalidad (texto libre)",
                  value: settings.systemPrompt,
                  rows: 8,
                  help: "Describe cómo es: qué transmite, expresiones que usa o evita, si usa emojis… Las reglas de seguridad (no inventar precios, no dar diagnósticos seguros, derivar urgencias) se añaden siempre.",
                },
              ]}
            />
          </TabsContent>
          <TabsContent value="instrucciones" className="max-w-3xl">
            <TextSettings
              title="Instrucciones"
              description="Cómo debe trabajar: qué datos pedir, qué ofrecer, qué no hacer."
              fields={[
                {
                  name: "instructions",
                  label: "Instrucciones",
                  value: settings.instructions,
                  rows: 12,
                  placeholder: "- Pide siempre la matrícula antes de dar cita.\n- Para chapa y pintura, pide fotos por correo y pásalo a una persona.",
                },
                {
                  name: "outOfHoursMessage",
                  label: "Fuera de horario",
                  value: settings.outOfHoursMessage,
                  rows: 3,
                  help: "Qué tener en cuenta cuando escriben con el taller cerrado. El asistente sigue respondiendo y dando citas.",
                },
              ]}
            />
          </TabsContent>
          <TabsContent value="servicios" className="max-w-3xl">
            <ServicesSettings
              services={services.map((s) => ({
                id: s.id,
                name: s.name,
                description: s.description,
                durationMinutes: s.durationMinutes,
                priceFrom: s.priceFrom === null ? null : Number(s.priceFrom),
                requiresAssessment: s.requiresAssessment,
                active: s.active,
              }))}
            />
          </TabsContent>
          <TabsContent value="horario" className="max-w-3xl">
            <HoursSettings
              capacity={settings.simultaneousCapacity}
              hours={[1, 2, 3, 4, 5, 6, 7].map((wd) => {
                const h = byDay.get(wd);
                return {
                  weekday: wd,
                  isOpen: h?.isOpen ?? false,
                  openTime: h?.openTime ?? "",
                  closeTime: h?.closeTime ?? "",
                  openTime2: h?.openTime2 ?? "",
                  closeTime2: h?.closeTime2 ?? "",
                };
              })}
              holidays={holidays.map((h) => ({ id: h.id, date: h.date, description: h.description, label: fmt(`${h.date}T12:00:00`, "EEEE d 'de' MMMM yyyy") }))}
            />
          </TabsContent>
          <TabsContent value="conocimiento" className="max-w-3xl space-y-4">
            <TextSettings
              title="Conocimiento"
              description="Información del taller que el asistente puede usar al responder."
              fields={[
                {
                  name: "knowledge",
                  label: "Información del taller",
                  value: settings.knowledge,
                  rows: 12,
                  placeholder: "Marcas con las que trabajamos, garantías, formas de pago, coche de sustitución, aparcamiento…",
                },
              ]}
            />
            <FaqSettings faqs={faqs.map((f) => ({ id: f.id, question: f.question, answer: f.answer }))} />
          </TabsContent>
          <TabsContent value="avisos" className="max-w-3xl">
            <NoticesSettings
              vars={TEMPLATE_VARS}
              testMode={settings.testNumbers.length > 0}
              settings={{
                readyNoticeEnabled: settings.readyNoticeEnabled,
                readyNoticeTemplate: settings.readyNoticeTemplate,
                reminderEnabled: settings.reminderEnabled,
                reminderTemplate: settings.reminderTemplate,
              }}
            />
          </TabsContent>
          <TabsContent value="probar" className="max-w-3xl">
            <TestChat assistantName={settings.assistantName} />
          </TabsContent>
          <TabsContent value="registro" className="max-w-4xl">
            <AiLog
              rows={logs.map((l) => ({
                id: l.id,
                at: fmt(l.createdAt, "d MMM, HH:mm:ss"),
                level: l.level,
                kind: l.kind,
                message: l.message,
                detail: l.detail,
                durationMs: l.durationMs,
                conversationId: l.conversationId,
                contactName: l.conversation ? l.conversation.contact.name || formatPhone(l.conversation.contact.phone) : null,
              }))}
            />
          </TabsContent>
        </Tabs>
      </PageBody>
    </>
  );
}
