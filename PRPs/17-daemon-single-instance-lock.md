# PRP 17 — Lock de instancia única del daemon (no más schedulers duplicados)

> **Status: ✅ Implementado (2026-07-25).** `daemon/src/lock.ts` (lock por
> `DATA_DIR`, stale-reclaim, release seguro) + wiring en `index.ts` (lock al
> tope del boot, `server.listen()` antes del scheduler/telegram, handler
> `EADDRINUSE`, release en shutdown) + flag `DAEMON_ALLOW_MULTIPLE` + 7 tests
> nuevos (`npm test -w daemon`: 53/53) + docs. **Verificado en vivo**: un
> segundo arranque fue rechazado por el lockfile ("otra instancia ya corre
> pid X, puerto 3099. Saliendo.") sin prender su scheduler, y NO borró el
> lockfile del dueño vivo. `npm run typecheck -w daemon` limpio. Mergeado por
> fases; PR al origin `custsees/business-os-custsees#17`.
>
> **Incidente que lo motivó** (2026-07-25): cuatro instancias del daemon
> `pedrod2g` corriendo a la vez (arranques repetidos de `npm run dev -w daemon`
> nunca detenidos), todas con el MISMO `crons.json` y el MISMO
> `TELEGRAM_BOT_TOKEN`. Cada una corre su propio scheduler y entrega a Telegram
> por salida — así que el cron `local-events-daily` de las 6 AM se disparó en
> las cuatro; las instancias con flota en memoria stale resolvían `events-scout`
> sin las tools de su skill y publicaban un "no tengo la herramienta
> `query_local_event_sources`" en el mismo topic. Diagnóstico completo abajo.
> Feature genérico → PR al origin repo.

## Goal

Que **una instalación del daemon corra a lo sumo UN scheduler + UN canal de
Telegram**. Un segundo proceso sobre la misma instalación debe **negarse a
arrancar** con un error claro (nombrando al proceso que ya tiene el lock) en
vez de disparar crons en silencio. Distintas instalaciones (clones separados
con su propio `DATA_DIR` / token / puerto — el modelo de `docs/MULTI-
DEPLOYMENT.md`) deben poder coexistir sin problema.

## Why

- **Incidente comprobado.** El daemon RIGHT NOW en `:3099` resuelve
  `events-scout` correctamente (`effectiveAllowedTools` incluye
  `mcp__business-os__query_local_event_sources`) y la fila de Supabase está
  bien (`tools: []` + `skills: ["local-events-scout"]`). Pero había **4
  procesos `pedrod2g`** vivos (PIDs distintos, arrancados 7/22, 7/23, 7/24).
  Los disparos manuales (`POST /schedule/:id/run`) pegan solo al de `:3099` y
  funcionaban; el disparo **agendado** de las 6 AM corre el scheduler interno
  de las 4 y las stale fallaban. El historial de `conversations` lo confirma:
  intermitente (✅ 21:46, ❌ 06:00, ✅ 14:54, ❌ 14:29) con config idéntica.
- **El orden de arranque hace que el puerto NO sea un mutex efectivo.** En
  `daemon/src/index.ts` el arranque es: `registry.init()` →
  `scheduler.start()` → `telegramChannel.start()` → **luego**
  `server.listen(config.PORT)`. O sea: el scheduler y Telegram arrancan
  **antes** de intentar ligar el puerto. Un segundo proceso ya prendió su
  scheduler (y ya se disparan crons) antes de siquiera chocar con
  `EADDRINUSE`. Y como el scheduler (croner) y el canal de Telegram mantienen
  el event loop vivo, el proceso duplicado no muere limpio — queda de zombi
  disparando crons.
- **La entrega de Telegram es de salida.** No necesita el puerto 3099; solo el
  token. Cuatro procesos con el mismo token = cuatro entregas potenciales del
  mismo cron. El puerto HTTP nunca fue una garantía de unicidad para lo que
  importa (scheduler + canal).
- **Nada avisa.** No hay log de "ya hay otra instancia"; los duplicados
  arrancan calladitos. `docs/MULTI-DEPLOYMENT.md` advierte del footgun pero no
  hay ninguna defensa en código.

## Fixed decisions (confirmadas con el owner, 2026-07-25)

| Decisión | Elección |
|---|---|
| Alcance del lock | **Por instalación**, identificada por `DATA_DIR` (donde viven cron state + el mapa chatKey→session). Dos clones con `DATA_DIR` distinto coexisten (multi-deploy intencional); dos procesos sobre el mismo `DATA_DIR` NO. |
| Qué protege | El **scheduler** y el **canal de Telegram** (los singletons peligrosos). Un duplicado se niega a arrancar por completo (`exit(1)`), no arranca "a medias". |
| Mecanismo | **Lockfile** `DATA_DIR/daemon.lock` con `{ pid, port, host, startedAt }`, adquirido en el TOPE del arranque (antes de `scheduler.start()`/`telegram.start()`). |
| Locks stale | Si el `pid` del lock ya no vive (`process.kill(pid, 0)` ⇒ `ESRCH`), se reclama automáticamente (un crash previo no deja al daemon trabado para siempre). |
| Endurecimiento extra | Reordenar el arranque: **`server.listen()` ANTES** de `scheduler.start()`/`telegram.start()`, con handler explícito de `EADDRINUSE` que sale limpio. Segundo cinturón, y garantiza que un proceso que no pudo ligar el puerto jamás dispare un cron. |
| Escape hatch | `DAEMON_ALLOW_MULTIPLE=1` salta el lock (para correr una segunda instancia deliberada sin scheduler, o para tests). Apagado por defecto. |
| White-label | Genérico, cero datos de instalación. PR al origin. |

## Design

### `daemon/src/lock.ts` (nuevo)

```ts
export interface LockInfo { pid: number; port: number; host: string; startedAt: string }

/**
 * Adquiere el lock de instancia única para esta instalación (dataDir).
 * - Sin lockfile, o con uno cuyo pid ya no vive (stale) ⇒ lo toma y devuelve ok.
 * - Con un lockfile cuyo pid SÍ vive ⇒ devuelve { ok: false, holder }.
 * Escritura atómica (write a .tmp + rename). No borra un lock vivo ajeno.
 */
export function acquireSingleInstanceLock(
  dataDir: string,
  self: { port: number },
): { ok: true; release: () => void } | { ok: false; holder: LockInfo }

/** true si el proceso `pid` sigue vivo (process.kill(pid,0): ESRCH=muerto, EPERM=vivo). */
export function isPidAlive(pid: number): boolean
```

- Ruta: `path.join(dataDir, 'daemon.lock')`. `dataDir` ya se crea en el boot.
- `release()` borra el lockfile **solo si sigue siendo nuestro** (pid propio),
  para no borrar el de otro que lo haya reclamado tras un stale.
- Unit-testeable sin red ni SDK (mismo estilo que `skills.test.ts`).

### `daemon/src/index.ts` (reordenado + lock)

```ts
fs.mkdirSync(AGENT_HOME, { recursive: true })
fs.mkdirSync(config.DATA_DIR, { recursive: true })

// 1) Lock ANTES de cualquier singleton con efectos (scheduler/telegram).
let releaseLock = () => {}
if (!config.DAEMON_ALLOW_MULTIPLE) {
  const lock = acquireSingleInstanceLock(config.DATA_DIR, { port: config.PORT })
  if (!lock.ok) {
    log.error({ holder: lock.holder, dataDir: config.DATA_DIR },
      `otra instancia del daemon ya corre para esta instalación (pid ${lock.holder.pid}, puerto ${lock.holder.port}) — saliendo. Detén la otra o usa DAEMON_ALLOW_MULTIPLE=1.`)
    process.exit(1)
  }
  releaseLock = lock.release
}

await registry.init()
registerChatRoutes(); /* …todas las rutas… */; registerTtsRoutes()

// 2) El puerto HTTP como segundo cinturón: ligar ANTES del scheduler/telegram.
const server = createServer()
server.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') {
    log.error({ port: config.PORT }, `puerto ${config.PORT} ocupado — otra instancia. Saliendo sin arrancar el scheduler.`)
    releaseLock()
    process.exit(1)
  }
  throw err
})
server.listen(config.PORT, () => {
  // 3) Solo aquí, con puerto + lock nuestros, prendemos los singletons.
  scheduler.start()
  void telegramChannel.start()
  log.info({ port: config.PORT, /* … */ }, 'business-os daemon listening')
})
```

`shutdown()` llama `releaseLock()` además de `scheduler.stop()` /
`telegramChannel.stop()`. Los handlers `uncaughtException`/`unhandledRejection`
ya salen con `exit(1)`; el lock stale se reclama en el próximo arranque, así
que un crash duro no deja la instalación trabada.

### `daemon/src/config.ts`

`DAEMON_ALLOW_MULTIPLE: z.coerce.boolean().default(false)` (patrón idéntico a
los otros flags booleanos como `ALLOW_CODING_TOOLS`).

### Por qué lockfile-por-DATA_DIR y no solo el puerto

El puerto solo detecta duplicados en el **mismo host:puerto**. Pero el peligro
real es **dos schedulers sobre la misma instalación** (mismo `crons.json`,
mismo token) — que podrían correr en puertos distintos y aun así entregar el
cron dos veces. `DATA_DIR` identifica la instalación, así que el lock:
- **permite** el multi-deploy legítimo (clones con `DATA_DIR`/token/puerto
  propios — `docs/MULTI-DEPLOYMENT.md`), y
- **bloquea** el footgun (un segundo `npm run dev -w daemon` del mismo clone).

El reorder del puerto es complementario: mata el caso mismo-puerto al instante
y garantiza que ningún proceso sin puerto dispare crons.

## Files to create / modify

| Archivo | Cambio |
|---|---|
| `daemon/src/lock.ts` | **nuevo** — `acquireSingleInstanceLock`, `isPidAlive`, `release` |
| `daemon/src/index.ts` | adquirir lock al tope; reordenar `listen` antes de `scheduler`/`telegram`; handler `EADDRINUSE`; `release` en shutdown |
| `daemon/src/config.ts` | flag `DAEMON_ALLOW_MULTIPLE` |
| `daemon/test/lock.test.ts` | **nuevo** — adquirir/negar/reclamar-stale/release |
| `daemon/README.md` | sección "una instancia por instalación" + la env nueva |
| `docs/MULTI-DEPLOYMENT.md` | referencia al guard (qué significa "misma instalación") |
| `.env.example` (daemon) | documentar `DAEMON_ALLOW_MULTIPLE` |

Sin migraciones, sin cambios de UI, sin cambios en el contrato del agente ni en
`crons.json`.

## Acceptance criteria

1. Con un daemon ya corriendo, un segundo `npm run dev -w daemon` sobre el
   MISMO `DATA_DIR` **sale con `exit(1)`** y loguea el pid/puerto del que tiene
   el lock — **sin** arrancar su scheduler ni el canal de Telegram (cero
   entrega de crons desde el duplicado).
2. Dos daemons con `DATA_DIR` distintos (multi-deploy) **ambos arrancan**.
3. Si el proceso que tenía el lock murió sin liberar (crash), el siguiente
   arranque **reclama** el lock stale y corre normal.
4. Shutdown limpio (SIGTERM/SIGINT) **libera** el lock (el próximo arranque no
   lo ve como ocupado).
5. `DAEMON_ALLOW_MULTIPLE=1` **salta** el lock (dos instancias arrancan).
6. Si el puerto está ocupado pero por alguna razón el lock no aplicó, el
   `EADDRINUSE` **sale limpio sin** haber arrancado el scheduler.
7. Un turno normal (chat/cron) del único daemon vivo sigue funcionando igual.

## Verification

1. `npm run typecheck -w daemon`, `npm test -w daemon` (los existentes + los
   nuevos de `lock.test.ts`).
2. Unit: `acquireSingleInstanceLock` sobre un dir temporal — segunda llamada
   (pid vivo simulado) devuelve `{ ok:false }`; con un pid muerto en el
   archivo, lo reclama; `release()` no borra un lock ajeno.
3. **Manual**: arrancar `npm run dev -w daemon`, luego un segundo en otra
   terminal → el segundo sale con el mensaje claro y el primero sigue solo.
   Matar el primero sin gracia (kill -9) y arrancar de nuevo → reclama el
   stale. Repetir el escenario del incidente y confirmar **una sola** entrega
   del cron.
4. Limpieza del incidente vigente (fuera del código, ya acordada aparte):
   dejar exactamente **un** proceso `pedrod2g` vivo.

## Future phase (fuera de alcance)

- Un `GET /health` que exponga `{ pid, startedAt, lockedInstall }` para que un
  supervisor externo detecte duplicados/deriva.
- Aviso proactivo (notificación al owner) cuando un arranque encuentra el lock
  tomado — hoy solo lo loguea.
- Migrar los `npm run dev -w daemon` de desarrollo a un supervisor (pm2/systemd)
  con `instances: 1` para que ni siquiera se puedan lanzar duplicados a mano.

## Upstream contribution

Bug de robustez 100% genérico (cualquier instalación con más de un `npm run
dev`/deploy mal detenido lo sufre). Tras merge a `main` del fork, PR a
`custsees/business-os-custsees` con el mismo branch — el origin se beneficia
directo (su propio clone también corría un daemon sin este guard).
