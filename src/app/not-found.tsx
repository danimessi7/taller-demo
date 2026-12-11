import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <p className="text-lg font-semibold">Página no encontrada</p>
      <p className="text-sm text-muted-foreground">No existe o no tienes permiso para verla.</p>
      <Button asChild variant="outline">
        <Link href="/panel">Volver al panel</Link>
      </Button>
    </div>
  );
}
