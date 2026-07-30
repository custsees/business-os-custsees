# PRP 14 — Entrega de crons a grupos y forum topics de Telegram

> **Status: ✅ Implementado y verificado en vivo (2026-07-24).** Daemon + UI
> de `/cron` + tests + docs. `npm run typecheck` (app y daemon), `npm run
> build`, `npm run i18n:lint` y `npm test -w daemon` (46/46, con 9 tests
> nuevos de normalización de destinos y validación de schema) limpios. El
> destino explícito reemplaza el broadcast; `telegram: true`/`false` legacy
> sigue intacto. El fix del log `"enviado"` de `broadcastToAllowed` (que
> reportaba éxito aunque todos los chunks fallaran) entró de paso al unificar
> la ruta de envío en `sendTo()`.
>
> **Test en vivo pasó** contra el supergrupo real `-1004328014268`, topic 2:
> job efímero creado vía `POST /schedule` con `telegram: {chatId, threadId}`,
> disparado con `POST /schedule/:id/run`, turno real del agente (10.6s,
> `errored:false`), y el log confirmó
> `{"chatId":"-1004328014268","threadId":2,"chunks":1,"msg":"sendTo:
> enviado"}` — con **cero** líneas `broadcastToAllowed` para ese job, o sea
> el destino explícito reemplazó el broadcast y NO se mandó ningún DM.
> Además, el daemon recargó vía `tsx watch` y normalizó el `crons.json`
> existente sin error (`false`→`[]`, `true`→`["allowlist"]`). Job de prueba
> borrado tras el test.
>
> Mergeado a `main` del fork y PR al origin abierto:
> `custsees/business-os-custsees#14`.

## Goal

Que un cron job pueda publicar su resultado en un **grupo/supergrupo de
Telegram** — incluyendo un **forum topic** específico (`message_thread_id`) —
además de (o en lugar de) los DMs actuales al allowlist. Caso concreto que
motiva esto: un cron de reporte automático que publica directo al topic 2 del
supergrupo `-1004328014268`, sin intervención humana, y termina ahí.

Todo por **configuración declarativa por job** (`crons.json` / `PUT
/schedule/:id`) con edición desde la UI de `/cron`. El agente no gana ningún
tool nuevo ni acceso a la API de Telegram.

## Why

- Hoy la única salida Telegram de un cron es `telegram: boolean`
  (`daemon/src/scheduler/types.ts:16`): cuando es `true`,
  `maybeSendTelegram()` (`daemon/src/scheduler/run-job.ts:21-28`) llama a
  `broadcastToAllowed()` (`daemon/src/channels/telegram/bot.ts:41-62`), que
  manda el texto **por DM a cada user id** de `TELEGRAM_ALLOWED_USER_IDS`.
  No existe forma de apuntar a un grupo ni a un topic.
- El spec externo que originó este PRP proponía que el **agente** hiciera el
  `POST https://api.telegram.org/bot<TOKEN>/sendMessage` crudo con
  fetch/curl. **Rechazado como mecanismo** (la capacidad sí se implementa,
  el mecanismo no): eso filtraría `TELEGRAM_BOT_TOKEN` al loop del agente
  (hoy vive solo en el daemon, `daemon/src/config.ts:24`), se saltaría el
  chunking de 4096 chars y la conversión markdown→HTML de
  `toTelegramChunks()` (`daemon/src/channels/telegram/format.ts`), y sería
  invisible para el run bus / historial de crons. La entrega es
  responsabilidad del canal, no del agente — igual que hoy.
- Bug conocido que este PRP arregla de paso (ya señalado en sesión del
  2026-07-23): `broadcastToAllowed` loguea `"enviado"`
  (`bot.ts:60`) incondicionalmente después del loop de chunks, aunque
  **todos** hayan fallado — así se enmascararon los `400 chat not found`
  del incidente del user id truncado.
- La UI de `/cron` (`CronJobCard.tsx:107,130`) solo edita
  label/schedule/prompt; ni siquiera el `telegram: true` actual es visible.
  El daemon tampoco lo expone: `ScheduleTask`
  (`daemon/src/scheduler/types.ts:28-37`) no incluye `telegram`, así que la
  UI no puede mostrarlo sin extender `list()`.

## Fixed decisions (confirmadas con el owner, 2026-07-24)

| Decisión | Elección |
|---|---|
| Mecanismo | Config declarativa por cron; el daemon entrega al terminar el run. **Sin** tool `send_telegram` para el agente (posible fase futura). |
| Dirección | Solo publicar. Cero cambios al gate de mensajes entrantes; el bot no conversa en el grupo. |
| Broadcast vs. destino | El destino explícito **reemplaza** el broadcast. La config es una lista de destinos donde `"allowlist"` puede ser uno más — sin dobles entregas implícitas. |
| UI | Sí: editor de destino en `CronJobCard` (`/cron`), además de config directa. |
| Token | `TELEGRAM_BOT_TOKEN` nunca sale del daemon. El agente jamás ve chat ids ni el token. |
| White-label | Nada específico de esta instalación en código: chat ids viven en `crons.json` (git-ignored, per-installation — `docs/MULTI-DEPLOYMENT.md`). Feature genérico → PR al origin repo. |

## Design

### Schema del job (daemon/src/scheduler/types.ts)

`telegram` pasa de `boolean` a unión retro-compatible:

```ts
export const telegramTargetSchema = z.object({
  /** Chat id numérico como string ("-1004328014268"). Supergrupos son negativos. */
  chatId: z.string().regex(/^-?\d+$/, 'chat id numérico'),
  /** message_thread_id del forum topic. Ausente ⇒ chat principal del grupo. */
  threadId: z.number().int().positive().optional(),
})

export type TelegramTarget = z.infer<typeof telegramTargetSchema>
export type TelegramDestination = 'allowlist' | TelegramTarget

telegram: z.union([
  z.boolean(),                    // legacy: true ⇒ ['allowlist'], false ⇒ []
  telegramTargetSchema,           // azúcar: un solo target
  z.array(z.union([z.literal('allowlist'), telegramTargetSchema])).min(1),
]).optional().default(false)
```

Normalizador único (exportado, unit-testeado):

```ts
export function telegramDestinations(job: CronJobConfig): TelegramDestination[]
// false/undefined → [] ; true → ['allowlist'] ; objeto → [objeto] ; array → array
```

`crons.json` existente sigue válido sin tocarlo (`telegram: true/false`).
El job del caso motivador queda:

```json
{ "id": "reporte-topic", "schedule": "...", "prompt": "...",
  "telegram": [{ "chatId": "-1004328014268", "threadId": 2 }] }
```

### Canal (daemon/src/channels/telegram/bot.ts)

Nuevo método público + refactor del existente:

```ts
/** Envía a UN chat (DM, grupo o topic). Devuelve true si TODOS los chunks llegaron. */
async sendTo(chatId: string, text: string, opts?: { threadId?: number }): Promise<boolean>
```

- Chunking + `parse_mode: 'HTML'` como hoy; `message_thread_id: opts.threadId`
  cuando está presente.
- Retry sin `parse_mode` si el parse HTML falla — paridad con lo que
  `handlers.ts:88-90` ya hace en respuestas normales y `broadcastToAllowed`
  nunca tuvo.
- Log de éxito **solo si todos los chunks llegaron**; en fallo, log `warn`
  con el error real de la API (fix del bug `"enviado"`).
- `broadcastToAllowed()` se reescribe como loop de `sendTo()` sobre el
  allowlist — una sola ruta de envío, el fix aplica a ambas.

### Entrega del cron (daemon/src/scheduler/run-job.ts)

`maybeSendTelegram()` itera `telegramDestinations(job)`:
`'allowlist'` → `broadcastToAllowed(body)`; target → `sendTo(chatId, body,
{ threadId })`. Sigue siendo fire-and-forget: ningún fallo de Telegram
afecta el reporte a conversations/push.

### Exposición al UI

- `ScheduleTask` (daemon `types.ts` + `scheduler.list()`) gana
  `telegram: TelegramDestination[]` (ya normalizado — la UI nunca ve la
  unión cruda).
- App: `CronJob` en `src/features/cron/hooks/useCronJobs.ts:6` gana el mismo
  campo; el patch de `onUpdate` lo pasa tal cual (las rutas
  `src/app/api/cron/[id]/route.ts` son proxies pass-through al daemon — cero
  cambios ahí; el daemon valida con el schema nuevo).
- `CronJobCard` (form de edición, `CronJobCard.tsx:107-137`): nueva sección
  "Entrega por Telegram" — checkbox *DMs al allowlist* + checkbox *Grupo/
  topic* con inputs `chatId` (texto, validación `-?\d+`) y `threadId`
  (número, opcional). Ambos apagados ⇒ `telegram: false`. El estado de la
  card (fuera de edición) muestra un badge del destino activo.
- i18n: claves nuevas bajo `ops.cronJobs` en `src/messages/{es,en}.json`;
  `npm run i18n:lint` limpio.

### Seguridad

- Publish-only: `isAllowed()` (`handlers.ts:51-55`) y el privacy mode del
  bot quedan intactos — miembros del grupo no pueden hablarle al agente.
- El chat id se valida como numérico en el schema (nunca un
  `@channelusername` arbitrario ni una URL).
- Prerequisito operativo (documentado, no código): el bot debe ser miembro
  del grupo destino con permiso de publicar en topics.

## Files to create / modify

| Archivo | Cambio |
|---|---|
| `daemon/src/scheduler/types.ts` | `telegramTargetSchema`, unión en `telegram`, `telegramDestinations()`, `ScheduleTask.telegram` |
| `daemon/src/scheduler/scheduler.ts` | `list()` incluye `telegram` normalizado |
| `daemon/src/scheduler/run-job.ts` | `maybeSendTelegram` itera destinos |
| `daemon/src/channels/telegram/bot.ts` | `sendTo()`, refactor `broadcastToAllowed`, fix log "enviado", retry sin HTML |
| `daemon/test/…` | unit tests: normalización de destinos, validación de schema (chat id no numérico rechazado, `threadId` sin `chatId` rechazado, legacy `true`/`false` intactos) |
| `src/features/cron/hooks/useCronJobs.ts` | tipo `CronJob.telegram` + pass-through en update |
| `src/features/cron/components/CronJobCard.tsx` | sección de entrega en el form + badge |
| `src/messages/es.json`, `src/messages/en.json` | claves `ops.cronJobs.*` nuevas |
| `daemon/README.md`, `docs/CALENDAR-AND-CRONS.md` | documentar el campo `telegram` extendido + prerequisito del bot en el grupo |

Sin migraciones, sin cambios de env vars, sin cambios en `agents.json`.

## Acceptance criteria

1. Un job con `telegram: [{chatId, threadId}]` publica su resultado (y sus
   errores, con el prefijo ⚠️ actual) en ese topic — y **no** manda DMs.
2. `telegram: true` sigue comportándose exactamente como hoy (DMs al
   allowlist); `crons.json` existente carga sin ediciones.
3. `telegram: ['allowlist', {chatId}]` entrega a ambos.
4. Un `PUT /schedule/:id` con chat id no numérico o `threadId` no entero
   positivo devuelve 400 con mensaje de zod claro.
5. Desde `/cron`, un owner/admin puede ver el destino actual de un job y
   cambiarlo entre allowlist / grupo-topic / apagado.
6. Si Telegram falla (bot fuera del grupo, chat inexistente), el run del
   cron NO falla, y el log del daemon muestra el error real de la API — no
   "enviado".
7. El agente no tiene ninguna vía para enviar a Telegram ni para ver el
   token: cero tools nuevos.

## Verification

1. `npm run typecheck` (app y daemon), `npm run build`, `npm run i18n:lint`,
   `npm test -w daemon` (los existentes + los nuevos).
2. Unit: `telegramDestinations()` sobre los 4 shapes; schema rechaza
   `chatId: "pepe"` y `threadId: 0`.
3. **Live** (esta instalación): añadir el bot `@guilu19_bot` al supergrupo
   `-1004328014268` (acción del owner), crear un job de prueba apuntando a
   `threadId: 2`, dispararlo con `POST /schedule/:id/run` (runNow),
   confirmar el mensaje en el topic, confirmar que NO llegó DM, borrar el
   job. Repetir con el bot fuera del grupo para verificar el criterio 6.
4. UI: editar un job desde `/cron`, guardar destino de grupo, recargar,
   confirmar persistencia en `crons.json`.

## Future phase (fuera de alcance)

- Tool `send_telegram` para el agente con targets por alias pre-registrados
  y scoping por agente (`agents.json` capabilities) — si algún día un agente
  necesita decidir el destino mid-turn.
- Conversación bidireccional en grupos/topics (sesiones por
  `(grupo, topic)`, gate de autorización por miembro).
- Destinos con alias nombrados reutilizables entre jobs.

## Upstream contribution

Feature 100% genérico de white-label (ningún chat id ni nada de esta
instalación en código): tras merge a `main` de este fork, PR a
`custsees/business-os-custsees` con el mismo branch. El fix del log
"enviado" beneficia al origin aunque no usen grupos.
