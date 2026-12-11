"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LEAD_STAGES } from "@/lib/labels";
import { setLeadStage } from "@/app/(app)/potenciales/actions";

export function LeadStageSelect({ contactId, stage }: { contactId: string; stage: string | null }) {
  const [pending, start] = useTransition();
  return (
    <Select
      value={stage ?? undefined}
      disabled={pending}
      onValueChange={(v) =>
        start(async () => {
          const r = await setLeadStage(contactId, v);
          if (r.ok) toast.success(r.message);
          else toast.error(r.error);
        })
      }
    >
      <SelectTrigger className="w-full" aria-label="Etapa como potencial">
        <SelectValue placeholder="No es potencial" />
      </SelectTrigger>
      <SelectContent>
        {LEAD_STAGES.map((s) => (
          <SelectItem key={s.value} value={s.value}>
            {s.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
