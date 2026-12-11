# [taller demo]

Aplicación de gestión de un taller mecánico: CRM, contactos, potenciales, calendario de citas, bandeja de entrada de WhatsApp compartida por el equipo y un asistente de IA que atiende a los clientes por WhatsApp y les da cita.

Interfaz en español de España y zona horaria Europe/Madrid.

## Tecnología

- Next.js 16 (App Router) con TypeScript, Tailwind CSS 4 y shadcn/ui
- SQLite con Prisma 7 (preparado para PostgreSQL)
- Better Auth: correo y contraseña, roles Administrador y Empleado
- Baileys para WhatsApp (fase 3), OpenRouter para la IA (fase 4)
- Un único proceso de Node (`server.ts`) que arranca la web y los servicios de fondo

## Requisitos

- Node.js 22 o posterior (recomendado 24 LTS)
- Nada más: la base de datos es un archivo SQLite en `data/`

## Puesta en marcha

```bash
npm install
cp .env.example .env        # en Windows: copy .env.example .env
# edita .env: BETTER_AUTH_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD y, para la IA, OPENROUTER_API_KEY
npm run setup               # crea la base de datos y carga los datos de ejemplo
npm run dev                 # http://localhost:3000
```

Entra con `ADMIN_EMAIL` y `ADMIN_PASSWORD`. Los datos de ejemplo crean tres empleados:
`laura@tallerdemo.es`, `javier@tallerdemo.es` y `marta@tallerdemo.es`, con la contraseña `Empleado2026!`.

## Scripts

| Script | Qué hace |
| --- | --- |
| `npm run dev` | Arranca el servidor propio en modo desarrollo |
| `npm run build` | Compila para producción |
| `npm start` | Arranca en producción (tras `npm run build`) |
| `npm run setup` | Aplica migraciones, genera el cliente y carga datos de ejemplo |
| `npm run db:seed` | Vuelve a cargar los datos de ejemplo (borra contactos, citas y conversaciones; conserva usuarios) |
| `npm run typecheck` / `npm run lint` | Comprobaciones |

## Arquitectura

Todo corre en un único proceso de Node de larga duración, arrancado por `server.ts`:

1. Prepara la base de datos y crea el primer administrador desde `.env`.
2. Arranca los servicios de fondo (WhatsApp, motor de IA y planificador de avisos).
3. Atiende las peticiones HTTP con Next.js.

Las instancias compartidas (cliente de Prisma, bus de eventos, conexión de WhatsApp) se guardan en `globalThis.__taller` (`src/server/runtime.ts`), así la recarga en caliente no las duplica. Por eso **no se puede desplegar en Vercel ni en plataformas sin servidor**: necesita un PC o un VPS con el proceso siempre encendido (por ejemplo con PM2).

```
server.ts              arranque del proceso único
src/app/(auth)/        inicio de sesión
src/app/(app)/         pantallas de la aplicación
src/server/            runtime, arranque y servicios de fondo
src/lib/               auth, sesión, fechas, etiquetas
prisma/                esquema, migraciones y datos de ejemplo
data/                  base de datos, sesión de WhatsApp y archivos subidos (no se sube a Git)
```

## Pasar a PostgreSQL

1. En `prisma/schema.prisma`, cambia `provider = "sqlite"` por `provider = "postgresql"`.
2. Instala el adaptador: `npm i @prisma/adapter-pg pg` y cámbialo en `src/server/runtime.ts`.
3. Cambia `DATABASE_URL` y genera migraciones nuevas con `npx prisma migrate dev`.
