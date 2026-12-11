import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Wrench } from "lucide-react";
import { getCurrentUser } from "@/lib/session";
import { prisma } from "@/lib/db";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function EntrarPage({ searchParams }: PageProps<"/entrar">) {
  const user = await getCurrentUser();
  const { volver } = await searchParams;
  const next = typeof volver === "string" && volver.startsWith("/") && !volver.startsWith("//") ? volver : "/panel";
  if (user) redirect(next);
  const business = await prisma.business.findUnique({ where: { id: 1 } });

  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/40 p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center gap-2 text-center">
          {business?.logoPath ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/logo" alt="" className="size-12 rounded-lg object-contain" />
          ) : (
            <div className="flex size-12 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Wrench className="size-6" />
            </div>
          )}
          <h1 className="text-xl font-semibold">{business?.name ?? "[taller demo]"}</h1>
          <p className="text-sm text-muted-foreground">Entra con tu correo y tu contraseña</p>
        </div>
        <LoginForm next={next} />
      </div>
    </main>
  );
}
