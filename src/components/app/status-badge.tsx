import { Bot } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { APPOINTMENT_STATUS_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { AppointmentStatus } from "@/generated/prisma/enums";

export const STATUS_STYLE: Record<AppointmentStatus, string> = {
  PENDIENTE: "bg-amber-50 text-amber-800 border-amber-200",
  CONFIRMADA: "bg-blue-50 text-blue-800 border-blue-200",
  EN_TALLER: "bg-violet-50 text-violet-800 border-violet-200",
  LISTO_PARA_RECOGER: "bg-emerald-50 text-emerald-800 border-emerald-200",
  ENTREGADO: "bg-slate-100 text-slate-700 border-slate-200",
  NO_PRESENTADO: "bg-rose-50 text-rose-800 border-rose-200",
  CANCELADA: "bg-slate-50 text-slate-500 border-slate-200 line-through",
};

export function StatusBadge({ status, className }: { status: AppointmentStatus; className?: string }) {
  return (
    <Badge variant="outline" className={cn(STATUS_STYLE[status], className)}>
      {APPOINTMENT_STATUS_LABEL[status]}
    </Badge>
  );
}

export function AiBadge({ className }: { className?: string }) {
  return (
    <Badge variant="outline" className={cn("gap-1 border-indigo-200 bg-indigo-50 text-indigo-700", className)}>
      <Bot className="size-3" />
      IA
    </Badge>
  );
}
