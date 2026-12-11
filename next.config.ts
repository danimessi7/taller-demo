import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Aplicación de trabajo con sesión en todas las pantallas: todo es dinámico,
  // así que no usamos Cache Components.
  cacheComponents: false,
  // Paquetes que no se empaquetan y se cargan tal cual desde node_modules.
  serverExternalPackages: ["baileys", "pino", "@libsql/client", "libsql", "@prisma/adapter-libsql"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
