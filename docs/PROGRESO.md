# Progreso de [taller demo]

Plan aprobado: https://claude.ai/artifact/LQSXhdQ4Dj2KTskaAL2wEB

| Fase | Estado |
| --- | --- |
| 1. Base: proyecto, base de datos, inicio de sesión, roles, pantallas y datos de ejemplo | Hecha y probada |
| 2. Contactos, potenciales y calendario | Hecha y probada |
| 3. WhatsApp por QR y bandeja en tiempo real | Hecha y probada con un móvil |
| 4. Asistente de IA | Hecha y probada por WhatsApp (modo prueba) |
| 5. Panel, avisos y repaso final | Pendiente |

## Dónde retomar (fase 5)

1. Panel: métricas (conversaciones, citas, potenciales, tiempo de primera respuesta) y gráfica de 30 días.
2. Planificador en `src/server/services.ts`: aviso «Listo para recoger» al cambiar la cita a ese estado y recordatorio el día anterior, cada uno con su interruptor y plantilla en `AiSettings`.
3. Repaso final y README.

## Notas

- Base de datos: Prisma 7 con el adaptador libSQL (sin compilar nada en Windows).
- En el PC de Dani: `C:\Users\danig\taller-demo`, Node 26, `npm run dev`.
- Asistente: `src/server/ai/` (openrouter, prompt, tools, engine). Se engancha con `runtime().services.onInbound`.
- Modo prueba: `AiSettings.testNumbers`; si tiene números, la IA solo responde a esos.
- En el PC de Dani npm no ejecuta `postinstall`: tras cambiar el esquema hay que lanzar `npx prisma generate` a mano.
