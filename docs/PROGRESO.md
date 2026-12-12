# Progreso de [taller demo]

Plan aprobado: https://claude.ai/artifact/LQSXhdQ4Dj2KTskaAL2wEB

| Fase | Estado |
| --- | --- |
| 1. Base: proyecto, base de datos, inicio de sesión, roles, pantallas y datos de ejemplo | Hecha y probada |
| 2. Contactos, potenciales y calendario | Hecha y probada |
| 3. WhatsApp por QR y bandeja en tiempo real | Hecha, falta probar con un móvil |
| 4. Asistente de IA | Pendiente |
| 5. Panel, avisos y repaso final | Pendiente |

## Dónde retomar (fase 3)

1. Instalar `baileys@7.2.1`, `qrcode` y `pino` (Baileys es ESM; solo lo importa `server.ts` a través de `src/server/services.ts`).
2. `src/server/whatsapp/manager.ts`: instancia única en `globalThis.__taller`, `useMultiFileAuthState` en `data/whatsapp-session/`, reconexión con espera creciente, estados en `WhatsAppState`, QR por el bus.
   - Ignorar grupos, estados, difusiones, newsletters y mensajes propios.
   - Guardar número y LID (`key.remoteJidAlt` / `isLidUser`, `isPnUser`).
   - `waMessageId` único para no duplicar mensajes al reconectar.
3. Código de Next.js: hablar con el gestor solo por `globalThis` (sin importar Baileys).
4. Ruta SSE `/api/eventos` suscrita a `getBus()` (eventos ya emitidos: `appointment`, `lead`, `contact`).
5. Bandeja `/bandeja` de tres columnas (hay 5 conversaciones de ejemplo en la base de datos).
6. Pestaña «Conexión de WhatsApp» en `/asistente`.

## Notas

- Base de datos: Prisma 7 con el adaptador libSQL (sin compilar nada en Windows).
- En el PC de Dani: `C:\Users\danig\taller-demo`, Node 26, `npm run dev`.
