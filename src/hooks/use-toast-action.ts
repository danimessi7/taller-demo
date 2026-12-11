"use client";

import { useActionState } from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/actions";

/** useActionState con avisos: muestra el mensaje o el error y llama a onSuccess. */
export function useToastAction(
  action: (prev: ActionResult | null, form: FormData) => Promise<ActionResult>,
  onSuccess?: (r: ActionResult) => void,
) {
  return useActionState<ActionResult | null, FormData>(async (prev, form) => {
    const result = await action(prev, form);
    if (result.ok) {
      if (result.message) toast.success(result.message);
      onSuccess?.(result);
    } else toast.error(result.error);
    return result;
  }, null);
}
