# PRP 16 — Proyectos en /board: agrupar, filtrar, cerrar con métricas

> **Status: ✅ Implementado.** Todas las fases landed (migración → API →
> feature hook/UI → integración en board → contrato del agente → docs, ver
> commits `7a3f612`..`5359cdf`). Proyectos como dimensión de agrupación sobre
> el board existente (chips arriba del kanban), cierre con estadísticas +
> reabrir, el agente opera proyectos por completo vía chat, y quick-add de
> tareas en el board. Inspirado en el spec de otra app del owner
> (`PRPs/project_and_task_specification.md`) — se tomó la **idea**, no la
> implementación. La vista de Proyectos del Command Deck (epic command-deck,
> PRP 05) se construye encima de esta base. Este status quedó desactualizado
> hasta esta reorganización de carpetas (2026-07-26) — el código y
> `docs/PROJECTS.md` ya reflejaban la implementación.

## Goal

Que las tareas de `/board` puedan agruparse en **proyectos**: crear un
proyecto desde el board, asignarle tareas (desde la UI o diciéndoselo al
agente), filtrar el board a un proyecto con un click, y **cerrarlo** cuando
termina — con un resumen de métricas (días abierto, % completado, promedio de
días por tarea) y la opción de reabrirlo. Además, un **quick-add** para crear
tareas directamente en una columna del board (hoy no existe ningún botón de
crear tarea: nacen del agente, el calendario o Todoist).

Regla de oro para el usuario nuevo: **un proyecto es solo una etiqueta de
color que agrupa tareas**. Las columnas siguen siendo el estado
(backlog/todo/en curso/done); los chips de arriba son el "de qué proyecto
estoy viendo". Nada más que aprender.

## Why

- Hoy no existe ninguna noción de proyecto: `tasks`
  (`supabase/migrations/00000000000000_base_schema.sql:108`) tiene status,
  priority, labels, assignees, subtareas — pero ninguna forma de agrupar "las
  12 tareas de la mudanza" y verlas juntas o cerrarlas juntas. Los labels no
  sirven para esto: no tienen ciclo de vida (abierto/cerrado) ni orden ni
  métricas, y están ocupados por el gate de Todoist (`docs/TODOIST.md`).
- El spec de referencia (`PRPs/project_and_task_specification.md`) demuestra
  el valor: filtro global por proyecto, paleta curada de colores, borrar =
  des-asignar en cascada (nunca borra tareas), y su feature más distintivo —
  el **cierre con analytics** (días abierto, % completado, promedio por
  tarea, listas agrupadas, reabrir).
- La infraestructura para hacerlo barato ya existe:
  - `useFiltersStore` (`src/shared/stores/filters-store.ts:9-16`) — un campo
    `projectId` entra igual que `labelId`/`assigneeId`.
  - `Modal` + `useToast` (PRP 15, `src/shared/components/`) — el modal de
    crear/editar/cerrar proyecto los reusa tal cual.
  - `/api/tasks` (GET/POST/PATCH con `requireTaskUser()` + service client) —
    el patrón exacto para `/api/projects`.
  - Realtime + local-first + `transformTask` (`useTasks.ts:51`) — un campo
    `project_id` más en el pipeline.
- **No hay botón de crear tarea en el board**: `KanbanBoard.tsx` solo mueve
  tareas (drag → `upsertLocalTask` + PATCH); la creación vive en el agente,
  `CalendarCommandCenter` y Todoist. Con proyectos, el quick-add se vuelve
  necesario ("las tareas que estoy creando" — owner).
- Analytics de cierre necesitan `completed_at`, que `tasks` **no tiene** (el
  spec de referencia sí lo tenía). Un trigger de DB lo captura en el único
  choke point por el que pasan TODOS los escritores (UI, agente, Todoist
  sync, API) — sin tocar ninguno de ellos.

## Fixed decisions (confirmadas con el owner, 2026-07-24)

| Decisión | Elección |
|---|---|
| Modelo | Proyecto = agrupador/filtro **sobre el mismo board**. Las columnas siguen siendo el enum fijo de status. **Rechazado**: los "custom Kanban statuses" del spec de referencia — chocan con el contrato del agente, Todoist sync y el calendario (blast radius enorme por un beneficio menor). |
| Cierre | Completo: modal de cierre con stats + re-asignación de tareas abiertas, sección de cerrados, vista de analytics (días abierto, % completado, promedio días/tarea) + Reabrir. Todo client-side sobre las tareas del proyecto. |
| UI | **Chip rail** horizontal arriba del board: `Todas` + un chip por proyecto (punto de color + nombre + conteo de abiertas) + `+`. Click filtra; click de nuevo limpia. Sin cambios en SidebarNav ni rutas nuevas. |
| Agente | Operación completa por chat: `create_task`/`update_task` aceptan proyecto por nombre, y acciones nuevas `create_project`/`query_projects`/`update_project`. "Crea el proyecto Mudanza y ponle estas 5 tareas" funciona end-to-end. |
| Quick-add | Sí: botón `+` por columna → título + crear; status = la columna, proyecto = el chip activo (si hay). `POST /api/tasks` existente. |
| Borrar proyecto | Cascade-unassign (`project_id = null` vía `on delete set null`), nunca borra tareas — igual que el spec de referencia. |
| Colores | Paleta curada de 10 (la del spec), guardada como hex (igual que `labels.color`); la paleta se impone en UI + zod, no en DB. |
| Todoist / calendario | Cero cambios: `sync.py` selecciona columnas explícitas y no conoce `project_id`; el pen del calendario tampoco. |
| White-label | Nada de esta instalación en código. PR al origin repo tras merge. |

## Design

### Migración `supabase/migrations/20260724000000_projects.sql` (append-only)

```sql
create table if not exists public.projects (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  color      text not null default '#6366f1',
  position   integer not null default 0,
  status     text not null default 'active' check (status in ('active','closed')),
  closed_at  timestamptz,
  tenant_id  uuid,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
-- set_updated_at trigger (ya existe la función en el schema base)

alter table public.tasks add column if not exists project_id uuid references public.projects(id) on delete set null;
alter table public.tasks add column if not exists completed_at timestamptz;
create index if not exists tasks_project_id_idx on public.tasks(project_id);

-- completed_at: capturado por trigger en el ÚNICO choke point (la DB), así
-- UI, agente, /api/tasks y Todoist sync lo alimentan sin tocarlos:
--   status → 'done'  ⇒ completed_at = now() (si no lo tenía)
--   status ← 'done'  ⇒ completed_at = null
```

RLS: enable + misma postura que `labels`/`tasks` (lectura autenticada
consistente con el schema base; escrituras vía service role desde rutas API).
Guardas idempotentes (`IF NOT EXISTS` / `drop policy if exists`).

### API (patrón `/api/tasks`: `requireTaskUser()` + `createServiceClient()`)

| Ruta | Hace |
|---|---|
| `GET /api/projects` | Lista proyectos (activos y cerrados) + conteo de tareas abiertas por proyecto |
| `POST /api/projects` | Crea `{name, color}`; `position` = nº de activos; valida color contra la paleta (zod) |
| `PATCH /api/projects/[id]` | Renombrar / recolorear / reordenar (`position`) / **cerrar** (`status:'closed'` + `reassignments: [{taskId, projectId\|null}]`, atómico: primero re-asigna, luego cierra con `closed_at`) / **reabrir** (`status:'active'`, `closed_at = null`) |
| `DELETE /api/projects/[id]` | Borra el proyecto; `on delete set null` des-asigna sus tareas en cascada |

### Tipos y pipeline de datos

- `Project` en `src/types/database.ts`; `Task.project_id: string | null` y
  `Task.completed_at: string | null`.
- `useTasks.ts`: `TaskRow.project_id`/`completed_at`, `transformTask`, y el
  handler realtime de UPDATE (`useTasks.ts:200-220`) ganan los campos.
- `LocalTaskRecord` (`src/lib/local-first/types.ts:31`): `projectId?` opcional
  (passthrough para tareas creadas offline).
- `useFiltersStore`: `projectId: string | null` + pill en `FilterBar`.

### Feature nuevo `src/features/projects/`

```
components/ProjectRail.tsx        chips: Todas · [● nombre n]* · [✓ cerrados] · +
components/ProjectModal.tsx       crear/editar (Modal PRP 15): nombre + paleta de 10 swatches; Borrar con confirm
components/ProjectCloseModal.tsx  stats (total/done/abiertas) + dropdown de re-asignación por tarea abierta + "Mover todas a Sin proyecto"
components/ClosedProjectModal.tsx analytics: días abierto · total · % completado · prom. días/tarea (completed_at − created_at) + listas done/abiertas + Reabrir
hooks/useProjects.ts              fetch + realtime (canal propio, patrón useTasks) + create/update/close/reopen/remove → toast PRP 15
```

- `ProjectRail` se monta en `src/app/(main)/board/page.tsx` arriba del
  board. Click en chip ⇒ `setFilter('projectId', id)`; click al chip activo ⇒
  limpia (toggle, como el spec). Los cerrados colapsan en un chip `✓ n` que
  abre la lista → `ClosedProjectModal`.
- **Empty state para el usuario nuevo**: sin proyectos, el rail muestra un
  único chip fantasma "＋ Crea tu primer proyecto" — un click y ya está en el
  modal. La UI se explica sola; sin proyecto asignado todo funciona igual
  que hoy.
- `TaskCard`: punto de color del proyecto (junto a los labels) cuando la
  tarea tiene proyecto y no hay filtro activo.
- `TaskDetailPanel`: fila "Proyecto" con selector (activos + "Sin proyecto")
  → `PATCH /api/tasks`.
- Quick-add en `KanbanColumn`: botón `+` en el header ⇒ input inline de
  título (Enter crea, Esc cancela) ⇒ `POST /api/tasks` con `status` de la
  columna y `project_id` del chip activo. Toast de éxito.

### Contrato del agente (`/api/openclaw/action` + `daemon/src/agent/tools/`)

- `create_task` / `update_task`: campo opcional `project` (nombre,
  case-insensitive contra proyectos **activos**; no encontrado ⇒ error que
  lista los nombres disponibles — el agente decide si crear).
- `query_tasks`: filtro opcional `project`.
- Acciones nuevas: `create_project {name, color?}` (color de la paleta o se
  asigna rotando), `query_projects {includeClosed?}` (con conteos),
  `update_project {project, name?, color?, status?}` — cerrar vía agente
  mueve las tareas abiertas a "Sin proyecto" automáticamente (documentado; la
  re-asignación fina es de la UI).
- Daemon: los 3 tools existentes en `tools/tasks.ts` extienden su schema y se
  agregan `create_project`/`query_projects`/`update_project`; entran solos al
  catálogo de `capabilities` y al tool-scoping por agente (PRP 13).

### Docs — "fácil de entender para cualquiera nuevo"

- `docs/PROJECTS.md` nuevo, corto, con el modelo mental en 3 líneas
  (proyecto = agrupador de color; columnas = estado; chips = filtro), el
  contrato API/agente, y el ciclo cerrar→analytics→reabrir.
- `AGENTS.md`: fila nueva en la tabla "How YOU operate each module".
- `README.md`: mención en la sección del board.

## Files to create / modify

| Archivo | Cambio |
|---|---|
| `supabase/migrations/20260724000000_projects.sql` | **nuevo** — tabla, FK + índice, `completed_at` + trigger, RLS |
| `src/app/api/projects/route.ts`, `.../projects/[id]/route.ts` | **nuevos** — CRUD + close/reopen |
| `src/features/projects/**` | **nuevo** — rail, modales, hook |
| `src/types/database.ts` | `Project`, `Task.project_id`, `Task.completed_at` |
| `src/features/tasks/hooks/useTasks.ts` | pipeline de los campos nuevos |
| `src/shared/stores/filters-store.ts` | filtro `projectId` |
| `src/features/tasks/components/FilterBar.tsx` | pill de proyecto |
| `src/features/tasks/components/KanbanBoard.tsx` / `KanbanColumn.tsx` | filtro por proyecto + quick-add |
| `src/features/tasks/components/ListView.tsx` | respeta el filtro de proyecto |
| `src/features/tasks/components/TaskCard.tsx` | punto de color del proyecto |
| `src/features/tasks/components/TaskDetailPanel.tsx` | selector de proyecto |
| `src/app/(main)/board/page.tsx` | monta `ProjectRail` |
| `src/lib/local-first/types.ts` (+ mappers) | `LocalTaskRecord.projectId?` |
| `src/app/api/openclaw/action/route.ts` | `project` en task-actions + 3 acciones nuevas |
| `daemon/src/agent/tools/tasks.ts` | schemas extendidos + tools nuevos |
| `src/messages/es.json`, `en.json` | namespace `tasks.projects.*` |
| `docs/PROJECTS.md`, `AGENTS.md`, `README.md` | docs |

Sin cambios en: Todoist sync, calendario, `crons.json`, permisos de rutas
(`/board` ya es owner/admin/member; members ven solo sus tareas por el
auto-filtro existente — los proyectos filtran encima, no debajo).

## Acceptance criteria

1. Desde `/board` puedo crear un proyecto (nombre + color de paleta) en un
   modal, y aparece como chip con su conteo de tareas abiertas.
2. Click en un chip filtra kanban Y lista a ese proyecto; click de nuevo (o
   "Todas") limpia. El filtro convive con los demás (label, assignee, d/w/m).
3. Puedo asignar/quitar proyecto a una tarea desde `TaskDetailPanel`, y por
   chat: "pon la tarea X en el proyecto Mudanza".
4. "Crea el proyecto Mudanza con las tareas A, B y C" funciona por chat/
   Telegram sin tocar la UI; `query_projects` devuelve proyectos con conteos.
5. Quick-add: `+` en una columna crea una tarea con ese status y el proyecto
   activo preseleccionado; toast de éxito; aparece por realtime.
6. Cerrar un proyecto muestra stats y me deja re-asignar cada tarea abierta
   (o todas a "Sin proyecto"); el proyecto pasa a la sección de cerrados; si
   estaba filtrado, el filtro se limpia.
7. Un proyecto cerrado muestra: días abierto, total, % completado, promedio
   de días/tarea, listas de done/abiertas, y **Reabrir** lo restaura.
8. Borrar un proyecto des-asigna sus tareas (siguen existiendo, sin
   proyecto) — verificado con tareas dentro.
9. `completed_at` se llena/limpia solo (trigger) sin importar quién cambió el
   status: drag en el board, agente, o Todoist sync.
10. Todoist sync y calendario siguen funcionando sin cambios.
11. Sin proyectos creados, el board se ve y funciona exactamente como hoy
    (+ el chip fantasma de crear); `docs/PROJECTS.md` explica el modelo en
    una pantalla.

## Verification

1. `npm run typecheck` (app y daemon), `npm run build`, `npm run i18n:lint`,
   `npm test -w daemon`.
2. Migración aplicada al proyecto Supabase real (`npx supabase db push`);
   smoke SQL: crear proyecto, asignar tarea, `update tasks set status='done'`
   ⇒ `completed_at` poblado; revert ⇒ null.
3. Manual (owner): flujo completo del acceptance 1-8 en `/board`; crear
   proyecto + tareas por chat (daemon vivo) y verificar que el board lo
   refleja por realtime.
4. Correr `integrations/todoist/sync.py` una vez y confirmar cero regresión.

## Future phase (fuera de alcance)

- Reordenar chips por drag (el spec lo tiene; v1 ordena por `position` de
  creación — un PATCH ya lo soporta, falta solo el drag de UI).
- Columnas kanban custom por proyecto (rechazado arriba; si algún día se
  quiere, es un PRP propio con migración del enum de status).
- Vista dedicada `/project/[id]` con más analytics (v1 usa modales).
- Proyectos en el calendario (pintar eventos ligados a tareas con el color
  del proyecto).

## Upstream contribution

Feature 100% genérico de white-label (tabla + API + UI + contrato del agente,
cero datos de instalación). Tras merge a `main` del fork, PR a
`custsees/business-os-custsees` con el mismo branch. El trigger de
`completed_at` beneficia al origin por sí solo (hoy nadie sabe *cuándo* se
completó una tarea).
