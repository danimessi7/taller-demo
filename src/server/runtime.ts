import { EventEmitter } from "node:events";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "@/generated/prisma/client";

/**
 * Almacén único del proceso. Vive en globalThis para que:
 * - server.ts (ejecutado con tsx) y el código empaquetado por Next.js
 *   compartan las mismas instancias aunque carguen el módulo por separado;
 * - la recarga en caliente de desarrollo no duplique conexiones.
 */
export type TallerRuntime = {
  prisma?: PrismaClient;
  bus?: EventEmitter;
  // Se rellenan en fases posteriores (WhatsApp, IA, planificador)
  services: Record<string, unknown>;
  bootedAt?: Date;
};

const g = globalThis as typeof globalThis & { __taller?: TallerRuntime };

export function runtime(): TallerRuntime {
  g.__taller ??= { services: {} };
  return g.__taller;
}

function databaseUrl() {
  const url = process.env.DATABASE_URL ?? "file:./data/taller.db";
  return url;
}

export function getPrisma(): PrismaClient {
  const rt = runtime();
  if (!rt.prisma) {
    // libSQL trae binarios precompilados (N-API) para Windows, macOS y Linux:
    // funciona con cualquier versión de Node sin compilar nada.
    const adapter = new PrismaLibSql({ url: databaseUrl() });
    rt.prisma = new PrismaClient({ adapter });
  }
  return rt.prisma;
}

export function getBus(): EventEmitter {
  const rt = runtime();
  if (!rt.bus) {
    rt.bus = new EventEmitter();
    // Muchas pestañas abiertas = muchos oyentes SSE
    rt.bus.setMaxListeners(0);
  }
  return rt.bus;
}
