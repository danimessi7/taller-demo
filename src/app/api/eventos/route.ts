import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getBus, runtime } from "@/server/runtime";

/**
 * Tiempo real con Server-Sent Events. Cada pestaña abierta se suscribe al
 * bus de eventos del proceso y recibe los cambios al momento.
 */
export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return new Response("No autorizado", { status: 401 });
  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { role: true, active: true } });
  if (!user?.active) return new Response("No autorizado", { status: 401 });

  const bus = getBus();
  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: unknown) => {
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          cleanup();
        }
      };
      const onEvent = (e: { type: string } & Record<string, unknown>) => {
        // El estado de WhatsApp (y su QR) solo interesa al administrador
        if (e.type === "whatsapp" && user.role !== "ADMIN") return send("whatsapp", { status: e.status });
        send(e.type, e);
      };
      bus.on("event", onEvent);
      send("hola", { bootedAt: runtime().bootedAt ?? null });
      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: latido\n\n`));
        } catch {
          cleanup();
        }
      }, 25_000);
      cleanup = () => {
        clearInterval(heartbeat);
        bus.off("event", onEvent);
      };
      request.signal.addEventListener("abort", () => {
        cleanup();
        try {
          controller.close();
        } catch {}
      });
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
