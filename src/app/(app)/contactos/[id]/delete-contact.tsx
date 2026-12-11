"use client";

import { ConfirmButton } from "@/components/app/confirm-button";
import { deleteContact } from "../actions";

export function DeleteContactButton({ id, name, children }: { id: string; name: string; children: React.ReactNode }) {
  return (
    <ConfirmButton
      title={`¿Eliminar a ${name}?`}
      description="Se borran también sus vehículos, citas, conversación y potencial. No se puede deshacer."
      onConfirm={() => deleteContact(id)}
    >
      {children}
    </ConfirmButton>
  );
}
