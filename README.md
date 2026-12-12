# [taller demo]

Aplicación de gestión de un taller mecánico: CRM, contactos, potenciales, calendario de citas, bandeja de entrada de WhatsApp compartida por el equipo y un asistente de IA que atiende a los clientes por WhatsApp y les da cita.

Interfaz en español de España y zona horaria Europe/Madrid.

## Tecnología

- Next.js 16 (App Router) con TypeScript, Tailwind CSS 4 y shadcn/ui
- SQLite con Prisma 7 (preparado para PostgreSQL)
- Better Auth: correo y contraseña, roles Administrador y Empleado
- Baileys para WhatsApp (conexión por QR) y OpenRouter para la IA (API compatible con OpenAI, con herramientas)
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

## WhatsApp

En **Asistente de IA › Conexión de WhatsApp** pulsa «Conectar» y escanea el QR desde el móvil del taller (WhatsApp › Dispositivos vinculados). La sesión se guarda en `data/whatsapp-session/` y se reconecta sola al reiniciar.

WhatsApp no permite oficialmente este tipo de conexión: usa preferiblemente un número dedicado al taller.

## Asistente de IA

1. Pon la clave en `.env`: `OPENROUTER_API_KEY="sk-or-v1-…"` (un solo par de comillas) y reinicia. La clave nunca llega al navegador.
2. En **Asistente de IA › Modelo** elige el modelo (por defecto, el Gemini Flash más reciente) y activa «Responder automáticamente».
3. Prueba en **Probar asistente**: usa la configuración real pero no envía nada y las citas solo se simulan.

Qué hace:

- Espera unos segundos (8 por defecto) a que el cliente termine de escribir, muestra «escribiendo…» y responde con los últimos 20 mensajes como contexto.
- Herramientas: consultar servicios y disponibilidad, crear, cambiar y cancelar citas, ver el estado del coche, guardar datos del contacto y pasar a una persona (como mucho 5 por respuesta).
- Reglas fijas: se presenta como asistente virtual, no inventa precios ni da diagnósticos seguros y, ante una urgencia, pasa la conversación a una persona y da el teléfono del taller.
- Si el cliente manda un audio o una imagen, le pide que lo escriba y marca la conversación para el equipo.
- Si alguien del equipo contesta, la IA se pausa en esa conversación (se reactiva desde la bandeja).
- **Modo prueba**: si escribes números en el campo correspondiente, la IA y los avisos solo se envían a esos números.
- Todo queda en **Registro**: respuestas, herramientas usadas, tiempos y errores.

## Avisos automáticos

En **Asistente de IA › Avisos**, cada uno con su interruptor y su plantilla (`{nombre}`, `{vehiculo}`, `{matricula}`, `{fecha}`, `{hora}`, `{servicio}`, `{taller}`):

- «Listo para recoger»: al pasar una cita a ese estado, una sola vez por cita.
- Recordatorio el día anterior: citas pendientes o confirmadas de mañana, entre las 10:00 y las 20:00.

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
src/server/whatsapp/   conexión con Baileys
src/server/ai/         OpenRouter, mensaje de sistema, herramientas y motor
src/server/notices.ts  avisos y recordatorios
src/lib/               auth, sesión, fechas, etiquetas
prisma/                esquema, migraciones y datos de ejemplo
data/                  base de datos, sesión de WhatsApp y archivos subidos (no se sube a Git)
```

## Pasar a PostgreSQL

1. En `prisma/schema.prisma`, cambia `provider = "sqlite"` por `provider = "postgresql"`.
2. Instala el adaptador: `npm i @prisma/adapter-pg pg` y cámbialo en `src/server/runtime.ts`.
3. Cambia `DATABASE_URL` y genera migraciones nuevas con `npx prisma migrate dev`.
