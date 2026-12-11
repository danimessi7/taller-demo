/**
 * Datos de ejemplo de [taller demo].
 *
 *   npm run db:seed
 *
 * Borra los datos del taller (contactos, citas, conversaciones, servicios…)
 * y los vuelve a crear. Conserva los usuarios que ya existan; crea el
 * administrador del .env y tres empleados de ejemplo si no están.
 */
import "dotenv/config";
import { addDays } from "date-fns";
import { getPrisma } from "../src/server/runtime";
import { bootstrap, createUserWithPassword } from "../src/server/bootstrap";
import { dayKey, fromMadrid, madrid } from "../src/lib/dates";
import { normalizePlate } from "../src/lib/format";
import type { AppointmentStatus, LeadStage } from "../src/generated/prisma/enums";

const prisma = getPrisma();

const EMPLOYEES = [
  { name: "Laura Martín", email: "laura@tallerdemo.es" },
  { name: "Javier Ruiz", email: "javier@tallerdemo.es" },
  { name: "Marta Gómez", email: "marta@tallerdemo.es" },
];
const EMPLOYEE_PASSWORD = "Empleado2026!";

const SERVICES = [
  { name: "Cambio de aceite y filtros", description: "Aceite según especificación del fabricante, filtro de aceite, aire y habitáculo.", durationMinutes: 60, priceFrom: 79, requiresAssessment: false },
  { name: "Frenos", description: "Revisión y cambio de pastillas y discos. Comprobación del líquido de frenos.", durationMinutes: 90, priceFrom: 120, requiresAssessment: false },
  { name: "Neumáticos", description: "Montaje, equilibrado y alineación. Trabajamos con todas las marcas.", durationMinutes: 45, priceFrom: 25, requiresAssessment: false },
  { name: "Revisión pre-ITV", description: "Revisamos luces, frenos, emisiones, suspensión y todo lo que mira la ITV.", durationMinutes: 60, priceFrom: 39, requiresAssessment: false },
  { name: "Diagnosis electrónica", description: "Lectura de averías con equipo de diagnosis y prueba del vehículo.", durationMinutes: 60, priceFrom: 45, requiresAssessment: false },
  { name: "Aire acondicionado", description: "Carga de gas, comprobación de fugas y limpieza del circuito.", durationMinutes: 60, priceFrom: 59, requiresAssessment: false },
  { name: "Embrague y distribución", description: "Sustitución de kit de embrague o de distribución. Presupuesto tras valoración.", durationMinutes: 240, priceFrom: null, requiresAssessment: true },
  { name: "Mecánica general", description: "Ruidos, fugas, suspensión, escape y cualquier otra reparación.", durationMinutes: 120, priceFrom: null, requiresAssessment: true },
];

const CONTACTS = [
  { name: "Antonio García López", phone: "34611223344", email: "antonio.garcia@example.com", tags: "particular", vehicle: ["4821 KJM", "Seat", "León", 2018, 92000] },
  { name: "María Fernández", phone: "34622334455", email: "maria.fdez@example.com", tags: "particular,habitual", vehicle: ["1290 LBC", "Volkswagen", "Golf", 2020, 61000] },
  { name: "José Luis Romero", phone: "34633445566", email: null, tags: "particular", vehicle: ["7345 HGT", "Renault", "Mégane", 2012, 178000] },
  { name: "Carmen Navarro", phone: "34644556677", email: "carmen.navarro@example.com", tags: "particular", vehicle: ["3302 MNP", "Toyota", "Corolla Hybrid", 2023, 18000] },
  { name: "Francisco Torres", phone: "34655667788", email: null, tags: "flota", vehicle: ["9087 JXZ", "Ford", "Transit Custom", 2017, 210000] },
  { name: "Lucía Jiménez", phone: "34666778899", email: "lucia.j@example.com", tags: "particular", vehicle: ["5561 KPS", "Peugeot", "208", 2019, 54000] },
  { name: "David Moreno", phone: "34677889900", email: null, tags: "particular", vehicle: ["2178 LDF", "Kia", "Sportage", 2021, 47000] },
  { name: "Ana Belén Ruiz", phone: "34688990011", email: "anabelen@example.com", tags: "particular,habitual", vehicle: ["6634 GHB", "Opel", "Corsa", 2009, 165000] },
  { name: "Manuel Díaz", phone: "34699001122", email: null, tags: "particular", vehicle: ["8810 KTR", "BMW", "Serie 1", 2018, 88000] },
  { name: "Isabel Muñoz", phone: "34610111213", email: "isabel.munoz@example.com", tags: "particular", vehicle: ["4455 LRG", "Citroën", "C4", 2021, 39000] },
  { name: "Talleres y Repartos Sur S.L.", phone: "34620212223", email: "flota@repartossur.example.com", tags: "empresa,flota", vehicle: ["1023 LHM", "Mercedes-Benz", "Vito", 2020, 145000] },
  { name: "Pablo Álvarez", phone: "34630313233", email: null, tags: "particular", vehicle: ["3876 JBN", "Hyundai", "i30", 2016, 121000] },
  { name: "Elena Castillo", phone: "34640414243", email: "elena.castillo@example.com", tags: "particular", vehicle: ["7719 MBK", "Dacia", "Sandero", 2024, 9000] },
  { name: "Raúl Ortega", phone: "34650515253", email: null, tags: "particular", vehicle: ["2290 HZC", "Audi", "A3", 2013, 189000] },
  { name: "Cristina Serrano", phone: "34660616263", email: "cristina.s@example.com", tags: "particular", vehicle: ["6012 LTV", "Mazda", "CX-5", 2022, 33000] },
] as const;

const LEAD_PLAN: { stage: LeadStage; interest: string; value: number | null }[] = [
  { stage: "NUEVO", interest: "Cambio de aceite y filtros", value: 85 },
  { stage: "NUEVO", interest: "Neumáticos", value: 320 },
  { stage: "NUEVO", interest: "Aire acondicionado", value: 59 },
  { stage: "EN_CONVERSACION", interest: "Embrague y distribución", value: 650 },
  { stage: "EN_CONVERSACION", interest: "Diagnosis electrónica", value: 45 },
  { stage: "PRESUPUESTO_ENVIADO", interest: "Frenos", value: 280 },
  { stage: "PRESUPUESTO_ENVIADO", interest: "Mecánica general", value: 420 },
  { stage: "CITA_AGENDADA", interest: "Revisión pre-ITV", value: 39 },
  { stage: "CITA_AGENDADA", interest: "Cambio de aceite y filtros", value: 95 },
  { stage: "CITA_AGENDADA", interest: "Frenos", value: 190 },
  { stage: "GANADO", interest: "Neumáticos", value: 410 },
  { stage: "GANADO", interest: "Embrague y distribución", value: 780 },
  { stage: "PERDIDO", interest: "Aire acondicionado", value: 59 },
];

async function main() {
  await bootstrap();

  // ── Limpieza de datos del taller (los usuarios se conservan) ──
  await prisma.$transaction([
    prisma.aiLog.deleteMany(),
    prisma.internalNote.deleteMany(),
    prisma.message.deleteMany(),
    prisma.conversation.deleteMany(),
    prisma.appointment.deleteMany(),
    prisma.lead.deleteMany(),
    prisma.vehicle.deleteMany(),
    prisma.contact.deleteMany(),
    prisma.service.deleteMany(),
    prisma.faq.deleteMany(),
    prisma.holiday.deleteMany(),
    prisma.businessHours.deleteMany(),
  ]);

  // ── Taller ──
  await prisma.business.update({
    where: { id: 1 },
    data: {
      name: "[taller demo]",
      address: "Calle de la Mecánica, 12, 28045 Madrid",
      phone: "+34 910 000 000",
      email: "hola@tallerdemo.es",
    },
  });

  // Lunes a viernes 8:30–14:00 y 15:30–19:00. Sábado y domingo cerrado.
  for (let weekday = 1; weekday <= 7; weekday++) {
    const open = weekday <= 5;
    await prisma.businessHours.create({
      data: open
        ? { weekday, isOpen: true, openTime: "08:30", closeTime: "14:00", openTime2: "15:30", closeTime2: "19:00" }
        : { weekday, isOpen: false },
    });
  }
  const holidays = [
    { date: "2026-12-08", description: "Inmaculada Concepción" },
    { date: "2026-12-25", description: "Navidad" },
    { date: "2027-01-01", description: "Año Nuevo" },
    { date: "2027-01-06", description: "Epifanía del Señor" },
  ];
  await prisma.holiday.createMany({ data: holidays });

  // ── Servicios ──
  const services = [];
  for (const [i, s] of SERVICES.entries()) {
    services.push(await prisma.service.create({ data: { ...s, sortOrder: i } }));
  }
  const serviceByName = new Map(services.map((s) => [s.name, s]));

  // ── Equipo ──
  for (const e of EMPLOYEES) {
    const exists = await prisma.user.findUnique({ where: { email: e.email } });
    if (!exists) await createUserWithPassword({ ...e, password: EMPLOYEE_PASSWORD, role: "EMPLEADO" });
  }
  const staff = await prisma.user.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } });
  const employees = staff.filter((u) => u.role === "EMPLEADO");
  const pickStaff = (i: number) => employees[i % employees.length] ?? staff[0];

  // ── Asistente de IA ──
  await prisma.aiSettings.update({
    where: { id: 1 },
    data: {
      enabled: false,
      assistantName: "Lucía",
      tone: "Cercano, amable y profesional. Tutea al cliente salvo que él use usted. Frases cortas.",
      systemPrompt:
        "Eres Lucía, la asistente virtual de [taller demo], un taller mecánico de Madrid. Atiendes a los clientes por WhatsApp: resuelves dudas sobre los servicios, das cita y consultas el estado de su vehículo. Siempre que puedas, termina ofreciendo una cita.",
      instructions: [
        "- Pide la matrícula y el modelo del coche antes de dar cita si no los tenemos.",
        "- Ofrece como máximo tres huecos libres a la vez.",
        "- Si el cliente pregunta por un presupuesto cerrado de una reparación, explica que hay que ver el coche y ofrece cita de valoración.",
        "- Deriva a una persona si el cliente se queja, pide hablar con alguien, o la conversación se complica.",
        "- No hables de temas que no tengan que ver con el taller.",
      ].join("\n"),
      knowledge: [
        "Dirección: Calle de la Mecánica, 12, 28045 Madrid. Hay aparcamiento en la calle.",
        "Horario: de lunes a viernes de 8:30 a 14:00 y de 15:30 a 19:00. Sábados y domingos cerrado.",
        "Formas de pago: tarjeta, efectivo y Bizum.",
        "Garantía de 12 meses en mano de obra y piezas.",
        "Tenemos coche de sustitución para reparaciones de más de un día, bajo disponibilidad.",
      ].join("\n"),
      outOfHoursMessage:
        "¡Hola! Ahora mismo el taller está cerrado. Abrimos de lunes a viernes de 8:30 a 14:00 y de 15:30 a 19:00. Si quieres, te doy cita ahora mismo.",
      simultaneousCapacity: 2,
      readyNoticeTemplate: "¡Hola {nombre}! Tu {vehiculo} ya está listo para recoger en [taller demo]. Te esperamos.",
      reminderTemplate: "¡Hola {nombre}! Te recordamos tu cita de mañana a las {hora} en [taller demo] para {servicio}. Si no puedes venir, avísanos por aquí.",
    },
  });
  await prisma.faq.createMany({
    data: [
      { question: "¿Necesito cita previa?", answer: "Sí, trabajamos con cita para no hacerte esperar. Te la doy por aquí en un momento.", sortOrder: 0 },
      { question: "¿Cuánto tarda un cambio de aceite?", answer: "Alrededor de una hora. Puedes esperar en el taller.", sortOrder: 1 },
      { question: "¿Pasáis la ITV por mí?", answer: "Hacemos la revisión pre-ITV y, si lo necesitas, llevamos el coche a la estación con un pequeño suplemento.", sortOrder: 2 },
      { question: "¿Trabajáis con mi seguro?", answer: "Trabajamos con las principales aseguradoras. Dinos cuál es la tuya y lo comprobamos.", sortOrder: 3 },
    ],
  });

  // ── Contactos y vehículos ──
  const now = new Date();
  const contacts = [];
  for (const [i, c] of CONTACTS.entries()) {
    const [plate, make, model, year, mileage] = c.vehicle;
    const created = addDays(now, -(60 - i * 3));
    contacts.push(
      await prisma.contact.create({
        data: {
          name: c.name,
          phone: c.phone,
          email: c.email,
          tags: c.tags,
          source: i % 3 === 0 ? "MANUAL" : "WHATSAPP",
          notes: i === 4 ? "Furgoneta de reparto: necesita el vehículo el mismo día." : null,
          createdAt: created,
          vehicles: { create: { plate: normalizePlate(plate), make, model, year, mileage } },
        },
        include: { vehicles: true },
      }),
    );
  }

  // ── Citas: próximas dos semanas, respetando horario y 2 elevadores ──
  const slots = ["09:00", "10:30", "12:00", "16:00", "17:30"];
  const holidaySet = new Set(holidays.map((h) => h.date));
  const plan: { contact: number; service: string; status: AppointmentStatus; origin: "IA" | "MANUAL" }[] = [
    { contact: 0, service: "Cambio de aceite y filtros", status: "EN_TALLER", origin: "MANUAL" },
    { contact: 1, service: "Revisión pre-ITV", status: "CONFIRMADA", origin: "IA" },
    { contact: 4, service: "Frenos", status: "LISTO_PARA_RECOGER", origin: "MANUAL" },
    { contact: 2, service: "Diagnosis electrónica", status: "CONFIRMADA", origin: "IA" },
    { contact: 3, service: "Neumáticos", status: "PENDIENTE", origin: "IA" },
    { contact: 5, service: "Aire acondicionado", status: "PENDIENTE", origin: "MANUAL" },
    { contact: 6, service: "Cambio de aceite y filtros", status: "CONFIRMADA", origin: "IA" },
    { contact: 7, service: "Mecánica general", status: "PENDIENTE", origin: "MANUAL" },
    { contact: 8, service: "Frenos", status: "PENDIENTE", origin: "IA" },
    { contact: 9, service: "Revisión pre-ITV", status: "CONFIRMADA", origin: "MANUAL" },
    { contact: 10, service: "Embrague y distribución", status: "PENDIENTE", origin: "MANUAL" },
    { contact: 11, service: "Neumáticos", status: "PENDIENTE", origin: "IA" },
    { contact: 12, service: "Cambio de aceite y filtros", status: "PENDIENTE", origin: "MANUAL" },
    { contact: 13, service: "Diagnosis electrónica", status: "PENDIENTE", origin: "IA" },
    { contact: 14, service: "Aire acondicionado", status: "PENDIENTE", origin: "MANUAL" },
    { contact: 1, service: "Neumáticos", status: "PENDIENTE", origin: "MANUAL" },
    { contact: 3, service: "Revisión pre-ITV", status: "PENDIENTE", origin: "IA" },
    { contact: 6, service: "Frenos", status: "PENDIENTE", origin: "MANUAL" },
  ];
  // Días laborables desde hoy
  const workdays: string[] = [];
  for (let d = 0; workdays.length < 10 && d < 21; d++) {
    const day = dayKey(addDays(now, d));
    const wd = madrid(fromMadrid(day, "12:00")).getDay(); // 0 domingo … 6 sábado
    if (wd === 0 || wd === 6 || holidaySet.has(day)) continue;
    workdays.push(day);
  }
  let p = 0;
  for (const [di, day] of workdays.entries()) {
    const perDay = di === 0 ? 3 : di % 2 === 0 ? 2 : 1;
    for (let k = 0; k < perDay && p < plan.length; k++, p++) {
      const item = plan[p];
      const contact = contacts[item.contact];
      const service = serviceByName.get(item.service)!;
      // Solo el primer día pueden tener estados de taller; el resto, pendientes/confirmadas
      const status: AppointmentStatus =
        di === 0 ? item.status : item.status === "EN_TALLER" || item.status === "LISTO_PARA_RECOGER" ? "CONFIRMADA" : item.status;
      await prisma.appointment.create({
        data: {
          contactId: contact.id,
          vehicleId: contact.vehicles[0]?.id,
          serviceId: service.id,
          assigneeId: pickStaff(p).id,
          startsAt: fromMadrid(day, slots[(k * 2 + di) % slots.length]),
          durationMinutes: service.durationMinutes,
          status,
          origin: item.origin,
          notes: item.origin === "IA" ? "Cita creada por el asistente por WhatsApp." : null,
        },
      });
    }
  }
  // Algunas citas pasadas para el historial y el gráfico
  const pastDays: string[] = [];
  for (let d = 1; pastDays.length < 12 && d < 60; d++) {
    const day = dayKey(addDays(now, -d));
    const wd = madrid(fromMadrid(day, "12:00")).getDay();
    if (wd === 0 || wd === 6 || holidaySet.has(day)) continue;
    pastDays.push(day);
  }
  for (let i = 0; i < pastDays.length; i++) {
    const contact = contacts[i % contacts.length];
    const service = services[i % services.length];
    const day = pastDays[i];
    await prisma.appointment.create({
      data: {
        contactId: contact.id,
        vehicleId: contact.vehicles[0]?.id,
        serviceId: service.id,
        assigneeId: pickStaff(i).id,
        startsAt: fromMadrid(day, slots[i % slots.length]),
        durationMinutes: service.durationMinutes,
        status: i % 6 === 5 ? "NO_PRESENTADO" : "ENTREGADO",
        origin: i % 3 === 0 ? "IA" : "MANUAL",
        createdAt: addDays(now, -(i * 2 + 4)),
      },
    });
  }

  // ── Potenciales ──
  for (const [i, l] of LEAD_PLAN.entries()) {
    const contact = contacts[i];
    await prisma.lead.create({
      data: {
        contactId: contact.id,
        stage: l.stage,
        serviceInterest: l.interest,
        estimatedValue: l.value,
        ownerId: l.stage === "NUEVO" ? null : pickStaff(i).id,
        position: i,
        lastActivityAt: addDays(now, -i),
      },
    });
  }

  // ── Conversaciones de ejemplo (para la bandeja, fase 3) ──
  const convos: {
    contact: number;
    assign?: number;
    ai: boolean;
    attention?: string;
    resolved?: boolean;
    msgs: [author: "CLIENTE" | "IA" | "EMPLEADO", text: string, minutesAgo: number][];
  }[] = [
    {
      contact: 1,
      ai: true,
      msgs: [
        ["CLIENTE", "Hola, quería pasar la ITV la semana que viene, ¿me podéis revisar antes el coche?", 180],
        ["IA", "¡Hola María! Soy Lucía, la asistente virtual de [taller demo]. Claro, la revisión pre-ITV cuesta desde 39 € y dura una hora. ¿Te viene bien mañana a las 10:30?", 179],
        ["CLIENTE", "Perfecto, mañana a las 10:30", 175],
        ["IA", "¡Hecho! Te espero mañana a las 10:30 con tu Golf 1290 LBC. Te mando un recordatorio el día antes.", 174],
      ],
    },
    {
      contact: 2,
      ai: false,
      attention: "El cliente pide hablar con una persona",
      msgs: [
        ["CLIENTE", "Buenas, se me ha encendido la luz del motor y el coche da tirones", 60],
        ["IA", "¡Hola José Luis! Soy Lucía, la asistente virtual de [taller demo]. Sin ver el coche no puedo decirte qué es, pero podemos hacerte una diagnosis electrónica (desde 45 €). ¿Quieres cita?", 59],
        ["CLIENTE", "Prefiero hablar con alguien del taller, por favor", 50],
        ["IA", "Claro, aviso ahora mismo a un compañero para que te escriba.", 49],
      ],
    },
    {
      contact: 4,
      assign: 0,
      ai: false,
      msgs: [
        ["CLIENTE", "¿Cómo va la furgoneta? La necesito para esta tarde", 30],
        ["EMPLEADO", "Hola Francisco, soy Laura. Ya hemos cambiado las pastillas, en media hora la tienes lista.", 25],
        ["CLIENTE", "Genial, gracias", 24],
      ],
    },
    {
      contact: 12,
      ai: true,
      msgs: [["CLIENTE", "Hola! Cuánto cuesta cambiar el aceite a un Sandero?", 8]],
    },
    {
      contact: 7,
      assign: 1,
      ai: true,
      resolved: true,
      msgs: [
        ["CLIENTE", "¿Abrís el sábado?", 2000],
        ["IA", "¡Hola Ana Belén! Soy Lucía, la asistente virtual de [taller demo]. Los sábados estamos cerrados; abrimos de lunes a viernes de 8:30 a 14:00 y de 15:30 a 19:00.", 1999],
        ["CLIENTE", "Vale, gracias", 1990],
      ],
    },
  ];
  for (const c of convos) {
    const contact = contacts[c.contact];
    const times = c.msgs.map((m) => new Date(now.getTime() - m[2] * 60_000));
    const last = c.msgs[c.msgs.length - 1];
    const firstInbound = times[0];
    const firstResponseIdx = c.msgs.findIndex((m) => m[0] !== "CLIENTE");
    const unread = last[0] === "CLIENTE" && !c.resolved ? c.msgs.filter((m, i) => m[0] === "CLIENTE" && i > c.msgs.findLastIndex((x) => x[0] !== "CLIENTE")).length : 0;
    await prisma.conversation.create({
      data: {
        contactId: contact.id,
        waJid: `${contact.phone}@s.whatsapp.net`,
        aiEnabled: c.ai,
        needsAttention: Boolean(c.attention),
        attentionReason: c.attention ?? null,
        assigneeId: c.assign !== undefined ? pickStaff(c.assign).id : null,
        status: c.resolved ? "RESUELTA" : "ABIERTA",
        resolvedAt: c.resolved ? times[times.length - 1] : null,
        unreadCount: unread,
        lastMessageAt: times[times.length - 1],
        lastMessagePreview: last[1].slice(0, 120),
        firstInboundAt: firstInbound,
        firstResponseAt: firstResponseIdx >= 0 ? times[firstResponseIdx] : null,
        createdAt: firstInbound,
        messages: {
          create: c.msgs.map((m, i) => ({
            direction: m[0] === "CLIENTE" ? "ENTRANTE" : "SALIENTE",
            author: m[0],
            authorUserId: m[0] === "EMPLEADO" && c.assign !== undefined ? pickStaff(c.assign).id : null,
            body: m[1],
            createdAt: times[i],
          })),
        },
      },
    });
  }
  const conv2 = await prisma.conversation.findFirst({ where: { contactId: contacts[2].id } });
  if (conv2) {
    await prisma.internalNote.create({
      data: { conversationId: conv2.id, authorId: pickStaff(1).id, body: "Cliente de hace años. Ofrecerle diagnosis gratis si viene esta semana." },
    });
  }

  const counts = await Promise.all([
    prisma.contact.count(),
    prisma.appointment.count(),
    prisma.lead.count(),
    prisma.service.count(),
    prisma.user.count(),
    prisma.conversation.count(),
  ]);
  console.log(
    `Datos de ejemplo cargados: ${counts[0]} contactos, ${counts[1]} citas, ${counts[2]} potenciales, ${counts[3]} servicios, ${counts[4]} usuarios, ${counts[5]} conversaciones.`,
  );
  console.log(`Empleados de ejemplo: ${EMPLOYEES.map((e) => e.email).join(", ")} (contraseña: ${EMPLOYEE_PASSWORD})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
