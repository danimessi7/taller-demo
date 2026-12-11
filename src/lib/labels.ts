import type {
  AppointmentOrigin,
  AppointmentStatus,
  LeadStage,
  Role,
  WhatsAppStatus,
} from "@/generated/prisma/enums";

export const ROLE_LABEL: Record<Role, string> = { ADMIN: "Administrador", EMPLEADO: "Empleado" };

export const LEAD_STAGES: { value: LeadStage; label: string }[] = [
  { value: "NUEVO", label: "Nuevo" },
  { value: "EN_CONVERSACION", label: "En conversación" },
  { value: "PRESUPUESTO_ENVIADO", label: "Presupuesto enviado" },
  { value: "CITA_AGENDADA", label: "Cita agendada" },
  { value: "GANADO", label: "Ganado" },
  { value: "PERDIDO", label: "Perdido" },
];
export const LEAD_STAGE_LABEL = Object.fromEntries(LEAD_STAGES.map((s) => [s.value, s.label])) as Record<
  LeadStage,
  string
>;

export const APPOINTMENT_STATUSES: { value: AppointmentStatus; label: string }[] = [
  { value: "PENDIENTE", label: "Pendiente" },
  { value: "CONFIRMADA", label: "Confirmada" },
  { value: "EN_TALLER", label: "En taller" },
  { value: "LISTO_PARA_RECOGER", label: "Listo para recoger" },
  { value: "ENTREGADO", label: "Entregado" },
  { value: "NO_PRESENTADO", label: "No se presentó" },
  { value: "CANCELADA", label: "Cancelada" },
];
export const APPOINTMENT_STATUS_LABEL = Object.fromEntries(
  APPOINTMENT_STATUSES.map((s) => [s.value, s.label]),
) as Record<AppointmentStatus, string>;

export const APPOINTMENT_ORIGIN_LABEL: Record<AppointmentOrigin, string> = { IA: "IA", MANUAL: "Manual" };

export const WHATSAPP_STATUS_LABEL: Record<WhatsAppStatus, string> = {
  DESCONECTADO: "Desconectado",
  ESPERANDO_QR: "Esperando QR",
  CONECTADO: "Conectado",
};

export const WEEKDAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
