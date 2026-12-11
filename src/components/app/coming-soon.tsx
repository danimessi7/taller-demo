import { Construction } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export function ComingSoon({ phase, items }: { phase: number; items: string[] }) {
  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col gap-3 sm:flex-row">
        <Construction className="size-5 shrink-0 text-muted-foreground" />
        <div className="space-y-2 text-sm">
          <p className="font-medium">Esta pantalla se completa en la fase {phase}.</p>
          <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
            {items.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}

export function StatCard({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <Card className="gap-1 py-4">
      <CardContent className="space-y-1 px-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-2xl font-semibold tabular-nums">{value}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}
