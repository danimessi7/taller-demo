/**
 * Servidor propio de [taller demo].
 *
 * Un único proceso de Node de larga duración que:
 *  1. prepara la base de datos y el primer administrador,
 *  2. arranca los servicios de fondo (WhatsApp, IA, planificador: fases 3 a 5),
 *  3. y después atiende las peticiones HTTP con Next.js.
 *
 * Las instancias se guardan en globalThis (ver src/server/runtime.ts), así que
 * la recarga en caliente de desarrollo no las duplica.
 */
import "dotenv/config";
import { createServer } from "node:http";
import next from "next";
import { bootstrap } from "./src/server/bootstrap";
import { startServices, stopServices } from "./src/server/services";

const port = parseInt(process.env.PORT || "3000", 10);
const hostname = process.env.HOST || "localhost";
const dev = process.env.NODE_ENV !== "production";

process.env.TZ ??= "Europe/Madrid";

async function main() {
  await bootstrap();
  await startServices();

  const app = next({ dev, hostname, port });
  const handle = app.getRequestHandler();
  await app.prepare();

  const server = createServer((req, res) => {
    handle(req, res);
  });
  server.listen(port, () => {
    console.log(`> [taller demo] en http://${hostname}:${port} (${dev ? "desarrollo" : "producción"})`);
  });

  const shutdown = async (signal: string) => {
    console.log(`\n> ${signal} recibido, cerrando…`);
    await stopServices();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err) => {
  console.error("Error al arrancar:", err);
  process.exit(1);
});
