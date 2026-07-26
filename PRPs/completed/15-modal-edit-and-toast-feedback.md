# PRP 15 — Edición en modal + feedback de éxito estándar (toast), con agente/skills visibles en el cron

> **Status: ✅ Implementado (2026-07-24).** `Modal` + `ToastProvider`/`useToast`
> nuevos en `src/shared`; cron (`CronJobCard`, con selector de agente y sus
> skills/tools en solo lectura) y agentes (`AgentCard`, `NewAgentForm`)
> migrados a modal; toast cableado en cron, agentes, settings (perfil/labels/
> Google Calendar), `EventEditor` y `LocalEventsCard`. `agentId` expuesto en
> `ScheduleTask`/`scheduler.list()` (daemon) y `CronJob`/`CronJobInput` (app) —
> mismo patrón que `telegram` en PRP 14, cero cambios en las rutas API (proxy
> pass-through). `npm run typecheck` (app y daemon), `npm run build`, `npm run
> i18n:lint` y `npm test -w daemon` (46/46) limpios.

## Goal

Dos cambios de UX transversales, más una pieza de información que hoy no
existe en la UI:

1. **Editar = abrir un modal.** El botón "Editar" de un cron job (y de un
   agente) abre un **modal** centrado (overlay + backdrop, Esc para cerrar),
   en vez del formulario inline que hoy se expande dentro de la card.
2. **Feedback de éxito estándar.** Al guardar un cambio, un **toast** global
   ("✓ Cambio guardado") confirma el éxito. La misma pieza reutilizable se
   usa en todos los lugares con edición (crons, agentes, settings,
   calendario, local-events) — hoy la mayoría no muestra **nada** al guardar.
3. **Agente + skills visibles en el cron.** El modal del cron muestra y
   permite elegir **qué agente** corre el job (`agentId`), y muestra las
   **skills y tools de ese agente como info de solo lectura**. Hoy el daemon
   ya corre cada cron como un agente (`run-job.ts:50`,
   `registry.resolve(job.agentId)`) pero la UI ni lo muestra ni lo deja
   cambiar.

Todo white-label y genérico: cero datos de esta instalación en código. Tras
merge al `main` del fork, PR al origin repo.

## Why

- **No hay modal ni toast compartidos hoy.** Un `grep` de `createPortal`,
  `role="dialog"`, `toast` en `src/shared` y `src/features` no devuelve
  ninguna primitiva reutilizable (solo diálogos ad-hoc como `SearchDialog`).
  Cada superficie que edita algo re-inventa el patrón.
- **La edición es inline, no modal.** `CronJobCard.tsx:296-426` y
  `AgentCard.tsx:147-344` expanden el formulario dentro de la card (`{editing
  && (…)}`). Funciona, pero empuja el contenido, no atrapa el foco y no es el
  patrón que el owner pidió estandarizar.
- **Al guardar no pasa nada visible.** Tanto `CronJobCard.handleSave`
  (`CronJobCard.tsx:171-192`) como `AgentCard.handleSave`
  (`AgentCard.tsx:62-82`) cierran el formulario en silencio si `result.ok`.
  Solo dos sitios muestran algo — el banner inline `profileMsg`/`calendarMsg`
  de settings (`settings/page.tsx:298-300`, `bg-success/10 text-success`) —
  y es ad-hoc, no reutilizable.
- **El agente del cron es invisible.** `cronJobSchema.agentId`
  (`daemon/src/scheduler/types.ts:42`) existe y el run lo usa
  (`run-job.ts:50`), pero `ScheduleTask` (`types.ts:70-81`) **no** lo expone,
  así que `scheduler.list()` no lo devuelve y `CronJob`/`CronJobInput`
  (`useCronJobs.ts:15-28,214-222`) no lo tienen. La UI no puede mostrar ni
  cambiar bajo qué agente (y por tanto con qué skills) corre un cron.
- **Las skills viven en el agente, no en el cron.** En esta arquitectura un
  cron *es* un agente durante su run; las skills son del agente
  (`AgentDetail.skills`, `useAgentFleet.ts:24`). Por eso "asignar skills a un
  cron" = elegir el agente y **mostrar** sus skills — no duplicar la config.

## Fixed decisions (confirmadas con el owner, 2026-07-24)

| Decisión | Elección |
|---|---|
| Skills en el cron | Se elige el **agente** (dropdown); sus skills/tools se muestran **solo lectura**. Para cambiar skills se edita el agente. **Sin** campo `skills` nuevo en el schema del cron — una sola fuente de verdad. |
| Feedback | **Toast global** reutilizable (`ToastProvider` + `useToast()`), auto-dismiss ~3s, variantes success/error. Montado en el root layout. |
| Edición | Botón "Editar" abre un **modal** compartido (`<Modal>`) para crons y agentes (edición y creación). |
| Alcance | Cron edit → modal; Agent edit + create → modal; Settings (perfil/labels/calendar) → toast; Calendar `EventEditor` + Local Events config → toast. |
| Reset de agente | El dropdown lista los agentes reales de la flota; el `default` va etiquetado "(por defecto)" y se guarda su **id concreto**. Así no hace falta "limpiar" `agentId` (evita el problema de `null` vs `optional` en zod). |
| White-label | Primitivas genéricas, cero datos de instalación. PR al origin. |

## Design

### Primitivas compartidas nuevas (`src/shared/components/`)

**`Modal.tsx`** — `<Modal open onClose title footer?>{children}</Modal>`:
- Render por `createPortal` a `document.body`; backdrop semitransparente;
  `Esc` y click-en-backdrop cierran; scroll-lock del body mientras está
  abierto; foco inicial al primer campo y trap básico dentro del diálogo
  (`role="dialog"`, `aria-modal`, `aria-labelledby`).
- Temático (light/dark) reusando los tokens existentes (`solid-card`,
  `border-border`, `text-foreground`) — sin colores hardcodeados.
- Responsive: `max-w-lg w-[calc(100%-2rem)] max-h-[85vh] overflow-y-auto`.

**`toast/`** — `ToastProvider` (context) + `useToast()`:
- `useToast()` devuelve `{ success(msg), error(msg), show({type,text}) }`.
- Render por portal en una región fija (esquina superior derecha, apilada),
  `role="status"` / `aria-live="polite"`, auto-dismiss ~3s, botón cerrar.
- El texto lo pasa quien llama (ya traducido con `useTranslations`), así el
  provider no depende de i18n. Claves comunes en `common.toast.*`
  (`saved`, `saveFailed`) para los callers que solo quieren el estándar.
- Se monta en `src/app/layout.tsx` **dentro** de `AuthProvider`, envolviendo
  `{children}` — cliente, por eso vive en un `ToastProvider` `'use client'`.

### Plumbing de `agentId` al UI del cron (espejo del patrón `telegram` de PRP 14)

- **Daemon** `ScheduleTask` (`types.ts`) gana `agentId?: string` y
  `scheduler.list()` (`scheduler.ts:52-60`) lo incluye. Cero cambios en
  `update()`/`run-job.ts` (ya hacen merge+revalidate y ya resuelven
  `job.agentId`).
- **App** `CronJob` y `CronJobInput` (`useCronJobs.ts`) ganan `agentId?:
  string`. Las rutas `src/app/api/cron/[id]/route.ts` y `route.ts` son
  proxies pass-through — el body con `agentId` llega al daemon sin cambios y
  el `cronJobSchema` (que ya tiene `agentId`) lo valida.

### Modal del cron (`CronJobCard.tsx`)

- El bloque `{editing && (…)}` inline se mueve a `<Modal open={editing}
  onClose={…} title={t('editTitle')}>`. Mismos campos actuales
  (label/schedule/prompt + sección Telegram de PRP 14) **más**:
  - **Selector de agente**: `<select>` con los agentes de la flota
    (reusa `useAgentFleet()` — ya devuelve `agents` con `skills` y
    `effectiveAllowedTools`, y la página de crons es owner/admin igual que
    settings). El `default` etiquetado "(por defecto)". `onChange` setea
    `form.agentId`.
  - **Info de solo lectura** del agente elegido: chips con sus `skills` y sus
    `effectiveAllowedTools` (mismo estilo que `AgentCard.tsx:347-353`),
    encabezado "Skills del agente" / "Tools del agente". Si el agente no
    declara skills, se omite esa fila.
- `handleSave` incluye `agentId` en el patch; al `result.ok` → `toast.success`
  y cierra el modal (en vez del cierre silencioso actual).
- El badge fuera de edición gana un chip con el nombre del agente asignado
  (además de los badges de Telegram existentes).

### Modal de agentes (`AgentCard.tsx` + `NewAgentForm.tsx`)

- Los formularios inline (`AgentCard.tsx:180-344`, y el form de
  `NewAgentForm`) se mueven a `<Modal>`. La lógica de campos
  (tools/skills/delegación/roles) no cambia — solo el contenedor.
- `handleSave`/`handleMakeDefault`/`handleDisable`/`onCreate` disparan
  `toast.success` en éxito y `toast.error` en fallo (hoy solo pintan
  `saveError` inline; se conserva el inline para errores de validación de
  campo y se **añade** el toast).

### Settings + calendario + local-events → toast

- `settings/page.tsx`: los guardados de **perfil**, **labels** y **Google
  Calendar** usan `useToast()`. Los banners `profileMsg`/`calendarMsg`
  inline se pueden retirar para éxito (el toast los reemplaza); se conserva
  el inline solo si hay un error de validación específico del formulario.
- `calendar/EventEditor.tsx` y `local-events/LocalEventsCard.tsx`: al guardar,
  `toast.success`.

### i18n

- `common.toast.saved` / `common.toast.saveFailed` (es/en).
- `ops.cronJobs`: `editTitle`, `fieldAgent`, `agentDefaultOption`,
  `agentSkills`, `agentTools`, `agentBadge`, `toastSaved`.
- `settings.agents`: `editTitle`, `createTitle` (para el título del modal).
- `npm run i18n:lint` limpio.

## Files to create / modify

| Archivo | Cambio |
|---|---|
| `src/shared/components/Modal.tsx` | **nuevo** — modal por portal, backdrop, Esc, scroll-lock, a11y |
| `src/shared/components/toast/ToastProvider.tsx` | **nuevo** — provider + región de toasts |
| `src/shared/components/toast/useToast.ts` | **nuevo** — hook `useToast()` |
| `src/shared/components/toast/index.ts` | **nuevo** — barrel |
| `src/app/layout.tsx` | montar `<ToastProvider>` dentro de `AuthProvider` |
| `daemon/src/scheduler/types.ts` | `ScheduleTask.agentId?` |
| `daemon/src/scheduler/scheduler.ts` | `list()` incluye `agentId` |
| `src/features/cron/hooks/useCronJobs.ts` | `CronJob.agentId?`, `CronJobInput.agentId?` |
| `src/features/cron/components/CronJobCard.tsx` | form → `<Modal>`, selector de agente + info skills/tools, chip de agente, toast |
| `src/features/agents-admin/components/AgentCard.tsx` | form → `<Modal>`, toast |
| `src/features/agents-admin/components/NewAgentForm.tsx` | form → `<Modal>`, toast |
| `src/app/(main)/settings/page.tsx` | perfil/labels/calendar → toast |
| `src/features/calendar/components/EventEditor.tsx` | guardar → toast |
| `src/features/local-events/components/LocalEventsCard.tsx` | guardar → toast |
| `src/messages/es.json`, `src/messages/en.json` | claves `common.toast.*`, `ops.cronJobs.*`, `settings.agents.*` |
| `daemon/README.md`, `docs/CALENDAR-AND-CRONS.md` | documentar `agentId` visible/editable en `/cron` |

Sin migraciones, sin cambios de env vars, sin cambios en `agents.json`, sin
campo nuevo en el schema del cron (el `agentId` ya existe).

## Acceptance criteria

1. Click en "Editar" (cron o agente) abre un **modal** centrado con backdrop;
   `Esc` y click-fuera lo cierran; el foco entra al primer campo.
2. Guardar un cambio (cron, agente, perfil, label, calendario, local-events)
   muestra un **toast de éxito** que se auto-descarta; un fallo muestra un
   toast de error con el mensaje real.
3. El modal del cron muestra el **agente** que lo corre y permite cambiarlo;
   al elegir un agente, se ven sus **skills y tools en solo lectura**.
4. Guardar el cron con otro agente persiste `agentId` en `crons.json` y el
   siguiente run corre bajo ese agente (`run-job.ts` ya lo resuelve).
5. `scheduler.list()` devuelve `agentId`; recargar `/cron` muestra el agente
   asignado sin re-fetch manual.
6. La primitiva `<Modal>` y `useToast()` viven en `src/shared` y son usadas
   por ≥2 features (crons y agentes) — no hay copia por feature.
7. Temas light/dark correctos en modal y toast; sin scroll horizontal en
   móvil.

## Verification

1. `npm run typecheck` (app y daemon), `npm run build`, `npm run i18n:lint`,
   `npm test -w daemon` limpios.
2. Manual (owner): en `/cron`, editar un job → modal abre; cambiar el agente
   → aparecen sus skills/tools; guardar → toast "✓ Cambio guardado"; recargar
   → agente persistido; disparar el job (runNow) y confirmar en el log del
   daemon `agentId` = el elegido.
3. Manual: en `/settings`, editar un agente en modal, guardar → toast;
   crear un agente en modal → toast. Editar nombre de perfil, un label, y la
   conexión de calendario → toast en cada uno.
4. A11y rápido: `Esc` cierra, foco atrapado en el diálogo, `aria-modal` y
   `role="status"` presentes.

## Future phase (fuera de alcance)

- Skills/tools override por-cron independientes del agente (requeriría campo
  `skills` en `cronJobSchema` + wiring en el run) — solo si algún día se
  quiere un cron con capacidades distintas a su agente sin crear un agente
  dedicado.
- Confirmaciones destructivas (borrar cron/deshabilitar agente) migradas del
  `window.confirm` actual (`CronJobCard.tsx:195`) al mismo `<Modal>`.
- Toasts con acción "deshacer" para mutaciones reversibles.

## Upstream contribution

Feature 100% genérico de white-label (primitivas de UI + plumbing de un campo
que ya existía). Tras merge a `main` del fork, PR a
`custsees/business-os-custsees` con el mismo branch.
