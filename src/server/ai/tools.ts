import { addDays, addMinutes } from "date-fns";
import { z } from "zod";
import { getPrisma } from "../runtime";
import { createAppointment, emit, updateAppointment } from "../crm";
import { checkSlot, findAvailableSlots } from "../scheduling";
import { dayKey, fmt, fromMadrid } from "@/lib/dates";
import { formatPlate, normalizePlate } from "@/lib/format";
import { APPOINTMENT_STATUS_LABEL } from "@/lib/labels";
import type { ToolDef } from "./openrouter";

/**
 * Herramientas del asistente. Cada una valida sus argumentos con Zod y
 * devuelve un objeto que se manda al modelo como JSON.
 * En el chat de prueba (test = true) las que escriben no guardan nada.
 */

export type ToolContext = {
  contactId: string | null;
  conversationId: string | null;
  test: boolean;
  /** Se marca si el asistente deriva la conversación a una persona */
  handedOver?: { reason: string; urgent: boolean };
};

const ACTIVE = ["PENDIENTE", "CONFIRMADA", "EN_TALLER"] as const;
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Formato AAAA-MM-DD");
const time = z.string().regex(/^\d{1,2}:\d{2}$/, "Formato HH:mm");

function when(d: Date) {
  return fmt(d, "EEEE d 'de' MMMM 'a las' HH:mm");
}

type Tool<S extends z.ZodType> = {
  description: string;
  schema: S;
  parameters: Record<string, unknown>;
  run: (args: z.infer<S>, ctx: ToolContext) => Promise<unknown>;
};

function tool<S extends z.ZodType>(t: Tool<S>) {
  return t;
}

const TOOLS = {
  consultar_servicios: tool({
    description: "Lista los servicios del taller con su duración y precio orientativo («desde»).",
    schema: z.object({}).passthrough(),
    parameters: { type: "object", properties: {} },
    async run() {
      const services = await getPrisma().service.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
      return services.map((s) => ({
        id: s.id,
        nombre: s.name,
        descripcion: s.description,
        duracion_minutos: s.durationMinutes,
        precio_desde_euros: s.priceFrom ? Number(s.priceFrom) : null,
        requiere_valoracion: s.requiresAssessment,
      }));
    },
  }),

  consultar_disponibilidad: tool({
    description:
      "Busca huecos libres para una cita. Devuelve horas de inicio disponibles por día. Úsala siempre antes de proponer o crear una cita.",
    schema: z.object({
      fecha_desde: day.optional(),
      dias: z.coerce.number().int().min(1).max(14).optional(),
      servicio_id: z.coerce.number().int().optional(),
    }),
    parameters: {
      type: "object",
      properties: {
        fecha_desde: { type: "string", description: "Primer día a mirar (AAAA-MM-DD). Por defecto, hoy." },
        dias: { type: "integer", description: "Cuántos días mirar (1-14). Por defecto 5." },
        servicio_id: { type: "integer", description: "Servicio, para saber la duración." },
      },
    },
    async run(a) {
      const service = a.servicio_id ? await getPrisma().service.findUnique({ where: { id: a.servicio_id } }) : null;
      const duration = service?.durationMinutes ?? 60;
      const from = a.fecha_desde ? fromMadrid(a.fecha_desde) : new Date();
      const slots = await findAvailableSlots({ from, days: a.dias ?? 5, durationMinutes: duration, limit: 200 });
      const all = new Map<string, string[]>();
      for (const s of slots) {
        const k = fmt(s, "EEEE d 'de' MMMM (yyyy-MM-dd)");
        all.set(k, [...(all.get(k) ?? []), fmt(s, "HH:mm")]);
      }
      // Como mucho 8 horas por día, repartidas entre mañana y tarde
      const byDay = new Map<string, string[]>();
      for (const [k, list] of all) {
        const step = Math.max(1, list.length / 8);
        byDay.set(k, list.length <= 8 ? list : Array.from({ length: 8 }, (_, i) => list[Math.floor(i * step)]));
      }
      return {
        duracion_minutos: duration,
        servicio: service?.name ?? null,
        huecos: Object.fromEntries(byDay),
        nota: byDay.size === 0 ? "No hay huecos en esos días. Prueba otras fechas." : "Ofrece al cliente dos o tres opciones, no la lista entera.",
      };
    },
  }),

  crear_cita: tool({
    description:
      "Reserva una cita para el cliente de esta conversación. Antes confirma con el cliente el día, la hora y el servicio.",
    schema: z.object({
      fecha: day,
      hora: time,
      servicio_id: z.coerce.number().int(),
      matricula: z.string().trim().max(15).optional(),
      notas: z.string().trim().max(500).optional(),
    }),
    parameters: {
      type: "object",
      properties: {
        fecha: { type: "string", description: "AAAA-MM-DD" },
        hora: { type: "string", description: "HH:mm, hora de Madrid" },
        servicio_id: { type: "integer" },
        matricula: { type: "string", description: "Matrícula del coche, si la sabes" },
        notas: { type: "string", description: "Lo que le pasa al coche, en pocas palabras" },
      },
      required: ["fecha", "hora", "servicio_id"],
    },
    async run(a, ctx) {
      const prisma = getPrisma();
      const service = await prisma.service.findUnique({ where: { id: a.servicio_id } });
      if (!service || !service.active) return { ok: false, error: "Ese servicio no existe. Usa consultar_servicios." };
      const startsAt = fromMadrid(a.fecha, a.hora.padStart(5, "0"));
      if (startsAt <= new Date()) return { ok: false, error: "Esa hora ya ha pasado." };
      if (ctx.test || !ctx.contactId) {
        const problem = await checkSlot(startsAt, service.durationMinutes);
        if (problem) return { ok: false, error: problem };
        return { ok: true, simulado: true, cita: { cuando: when(startsAt), servicio: service.name }, nota: "Chat de prueba: no se ha guardado." };
      }
      // Evita duplicados si el modelo repite la llamada
      const dup = await prisma.appointment.findFirst({
        where: { contactId: ctx.contactId, startsAt, status: { in: [...ACTIVE] } },
      });
      if (dup) return { ok: true, id: dup.id, cita: { cuando: when(startsAt), servicio: service.name }, nota: "Ya estaba reservada." };

      let vehicleId: string | null = null;
      if (a.matricula) {
        const plate = normalizePlate(a.matricula);
        const v = await prisma.vehicle.findUnique({ where: { plate } });
        if (v && v.contactId === ctx.contactId) vehicleId = v.id;
        else if (!v && plate.length >= 4) vehicleId = (await prisma.vehicle.create({ data: { contactId: ctx.contactId, plate } })).id;
      } else {
        const vehicles = await prisma.vehicle.findMany({ where: { contactId: ctx.contactId }, take: 2 });
        if (vehicles.length === 1) vehicleId = vehicles[0].id;
      }
      const r = await createAppointment({
        contactId: ctx.contactId,
        serviceId: service.id,
        vehicleId,
        startsAt,
        durationMinutes: service.durationMinutes,
        origin: "IA",
        notes: a.notas ?? null,
      });
      if (!r.ok) return { ok: false, error: r.error };
      return { ok: true, id: r.id, cita: { cuando: when(startsAt), servicio: service.name } };
    },
  }),

  cambiar_cita: tool({
    description: "Cambia el día u hora de una cita del cliente. Usa el id que aparece en sus próximas citas.",
    schema: z.object({ cita_id: z.string(), fecha: day, hora: time }),
    parameters: {
      type: "object",
      properties: { cita_id: { type: "string" }, fecha: { type: "string", description: "AAAA-MM-DD" }, hora: { type: "string", description: "HH:mm" } },
      required: ["cita_id", "fecha", "hora"],
    },
    async run(a, ctx) {
      const appt = await ownAppointment(a.cita_id, ctx);
      if (!appt) return { ok: false, error: "No encuentro esa cita entre las del cliente." };
      const startsAt = fromMadrid(a.fecha, a.hora.padStart(5, "0"));
      if (startsAt <= new Date()) return { ok: false, error: "Esa hora ya ha pasado." };
      if (ctx.test) {
        const problem = await checkSlot(startsAt, appt.durationMinutes, { excludeId: appt.id });
        return problem ? { ok: false, error: problem } : { ok: true, simulado: true, nueva_hora: when(startsAt) };
      }
      const r = await updateAppointment(appt.id, { startsAt, status: "PENDIENTE" });
      return r.ok ? { ok: true, nueva_hora: when(startsAt) } : { ok: false, error: r.error };
    },
  }),

  cancelar_cita: tool({
    description: "Cancela una cita del cliente cuando él lo pide. Confírmalo antes con el cliente.",
    schema: z.object({ cita_id: z.string() }),
    parameters: { type: "object", properties: { cita_id: { type: "string" } }, required: ["cita_id"] },
    async run(a, ctx) {
      const appt = await ownAppointment(a.cita_id, ctx);
      if (!appt) return { ok: false, error: "No encuentro esa cita entre las del cliente." };
      if (ctx.test) return { ok: true, simulado: true };
      const r = await updateAppointment(appt.id, { status: "CANCELADA" });
      return r.ok ? { ok: true, cancelada: when(appt.startsAt) } : { ok: false, error: r.error };
    },
  }),

  estado_vehiculo: tool({
    description: "Dice en qué estado está el coche del cliente en el taller (pendiente, en taller, listo para recoger…).",
    schema: z.object({ matricula: z.string().optional() }),
    parameters: { type: "object", properties: { matricula: { type: "string", description: "Opcional, si tiene varios coches" } } },
    async run(a, ctx) {
      if (!ctx.contactId) return { citas: [], nota: "Chat de prueba: no hay cliente real." };
      const plate = a.matricula ? normalizePlate(a.matricula) : null;
      const appts = await getPrisma().appointment.findMany({
        where: {
          contactId: ctx.contactId,
          startsAt: { gte: addDays(new Date(), -45) },
          ...(plate ? { vehicle: { plate } } : {}),
        },
        include: { service: true, vehicle: true },
        orderBy: { startsAt: "desc" },
        take: 5,
      });
      return {
        citas: appts.map((x) => ({
          cuando: when(x.startsAt),
          servicio: x.service?.name ?? null,
          coche: x.vehicle ? formatPlate(x.vehicle.plate) : null,
          estado: APPOINTMENT_STATUS_LABEL[x.status],
        })),
      };
    },
  }),

  guardar_datos_contacto: tool({
    description: "Guarda los datos que el cliente te diga: su nombre, email o los datos de su coche.",
    schema: z.object({
      nombre: z.string().trim().min(2).max(120).optional(),
      email: z.string().trim().email().optional(),
      matricula: z.string().trim().max(15).optional(),
      marca: z.string().trim().max(40).optional(),
      modelo: z.string().trim().max(60).optional(),
      anio: z.coerce.number().int().min(1950).max(2100).optional(),
      kilometros: z.coerce.number().int().min(0).max(2_000_000).optional(),
    }),
    parameters: {
      type: "object",
      properties: {
        nombre: { type: "string", description: "Nombre y, si lo dice, apellidos" },
        email: { type: "string" },
        matricula: { type: "string" },
        marca: { type: "string" },
        modelo: { type: "string" },
        anio: { type: "integer" },
        kilometros: { type: "integer" },
      },
    },
    async run(a, ctx) {
      if (ctx.test || !ctx.contactId) return { ok: true, simulado: true };
      const prisma = getPrisma();
      const saved: string[] = [];
      const data: { name?: string; email?: string } = {};
      if (a.nombre) data.name = a.nombre;
      if (a.email) data.email = a.email;
      if (Object.keys(data).length) {
        await prisma.contact.update({ where: { id: ctx.contactId }, data });
        saved.push(...Object.keys(data));
      }
      if (a.matricula) {
        const plate = normalizePlate(a.matricula);
        const vehicleData = { make: a.marca, model: a.modelo, year: a.anio, mileage: a.kilometros };
        const v = await prisma.vehicle.findUnique({ where: { plate } });
        if (v && v.contactId !== ctx.contactId) return { ok: false, error: "Esa matrícula ya está a nombre de otro cliente. Pásalo a una persona si hace falta." };
        if (v) await prisma.vehicle.update({ where: { id: v.id }, data: vehicleData });
        else if (plate.length >= 4) await prisma.vehicle.create({ data: { contactId: ctx.contactId, plate, ...vehicleData } });
        saved.push("vehiculo");
      } else if (a.marca || a.modelo || a.anio || a.kilometros) {
        const vehicles = await prisma.vehicle.findMany({ where: { contactId: ctx.contactId }, take: 2 });
        if (vehicles.length === 1) {
          await prisma.vehicle.update({
            where: { id: vehicles[0].id },
            data: { make: a.marca, model: a.modelo, year: a.anio, mileage: a.kilometros },
          });
          saved.push("vehiculo");
        } else return { ok: false, error: "Necesito la matrícula para guardar los datos del coche." };
      }
      emit("contact", { id: ctx.contactId });
      return { ok: true, guardado: saved };
    },
  }),

  derivar_a_persona: tool({
    description:
      "Pasa la conversación a una persona del taller: urgencias, quejas, presupuestos que necesitan verse, o cuando no sepas responder o el cliente lo pida.",
    schema: z.object({ motivo: z.string().trim().min(2).max(300), urgente: z.boolean().optional() }),
    parameters: {
      type: "object",
      properties: {
        motivo: { type: "string", description: "Por qué, en una frase, para el equipo" },
        urgente: { type: "boolean" },
      },
      required: ["motivo"],
    },
    async run(a, ctx) {
      ctx.handedOver = { reason: a.motivo, urgent: Boolean(a.urgente) };
      const business = await getPrisma().business.findUnique({ where: { id: 1 }, select: { phone: true } });
      return {
        ok: true,
        nota: "Despídete diciendo que una persona del taller le contestará en cuanto pueda." + (a.urgente && business?.phone ? ` Es urgente: dale el teléfono ${business.phone}.` : ""),
      };
    },
  }),
};

export type ToolName = keyof typeof TOOLS;

async function ownAppointment(id: string, ctx: ToolContext) {
  if (!ctx.contactId) return null;
  const a = await getPrisma().appointment.findUnique({ where: { id } });
  if (!a || a.contactId !== ctx.contactId || !(ACTIVE as readonly string[]).includes(a.status)) return null;
  return a;
}

export const TOOL_DEFS: ToolDef[] = Object.entries(TOOLS).map(([name, t]) => ({
  type: "function",
  function: { name, description: t.description, parameters: t.parameters },
}));

export async function runTool(name: string, rawArgs: string, ctx: ToolContext): Promise<unknown> {
  const t = (TOOLS as Record<string, Tool<z.ZodType>>)[name];
  if (!t) return { ok: false, error: `No existe la herramienta ${name}` };
  let args: unknown;
  try {
    args = rawArgs ? JSON.parse(rawArgs) : {};
  } catch {
    return { ok: false, error: "Argumentos no válidos (JSON)" };
  }
  const parsed = t.schema.safeParse(args ?? {});
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  return t.run(parsed.data, ctx);
}

/** Próximas citas del cliente, para el contexto del asistente. */
export async function upcomingAppointments(contactId: string) {
  const list = await getPrisma().appointment.findMany({
    where: { contactId, startsAt: { gte: addMinutes(new Date(), -60) }, status: { in: [...ACTIVE] } },
    include: { service: true },
    orderBy: { startsAt: "asc" },
    take: 5,
  });
  return list.map((a) => ({ id: a.id, cuando: when(a.startsAt), dia: dayKey(a.startsAt), servicio: a.service?.name ?? null, estado: APPOINTMENT_STATUS_LABEL[a.status] }));
}
