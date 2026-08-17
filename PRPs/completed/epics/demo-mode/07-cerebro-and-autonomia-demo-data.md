# PRP 07: Cerebro and Autonomía demo data

> **Epic:** Demo Mode (`demo-mode`)
> **Status:** Not started.
> **Dependencies:** PRP 01.
> **Branch:** `feat/demo-mode-cerebro-autonomia`, from `main` after PRP 01.
> **Ships:** a synthetic brain graph and a populated autonomy board. Two
> surfaces in one PRP because each is small, and because both are overlays on
> something that already exists rather than whole datasets.

---

## Part A — Cerebro (`/segundo-cerebro`)

### Ground truth (verified 2026-08-15)

- `src/features/cerebro/server/graph.ts` parses **the filesystem** —
  `MEMORY_ROOT` (or `BUSINESS_OS_ROOT`), in two supported layouts (`nested`
  and `flat`), using `node:fs/promises`. Its header comment states it is
  read-only and "corre en Node (route handlers), jamás en el cliente."
- With `MEMORY_ROOT` unset the page renders an honest empty state
  (`emptyStateTitle`: "Point `MEMORY_ROOT` at your curated markdown").
- Routes: `/api/cerebro/graph`, `/api/cerebro/node`, `/api/cerebro/memory`
  (write), `/api/cerebro/synthesize`.
- `AGENTS.md` documents that `/api/cerebro/memory` 503s when `MEMORY_ROOT` is
  unset, and that the agent should say memory was skipped and carry on.

### The constraint this creates

Cerebro's demo **cannot** be "point at a different folder." A demo that
requires the operator to create files on disk is not a switch, and pointing
`MEMORY_ROOT` anywhere is an installation-level change with agent-visible
consequences. The demo graph has to be a **constructed `CerebroGraph` object**
built on the client — which is what the epic's interception rule already
requires anyway.

### Changes

- A demo graph module producing a real `CerebroGraph`: ~25 nodes across the
  supported `CerebroNodeType` values, ~40 edges across the `CerebroEdgeKind`
  values, at least one `BrokenRef` (the broken-link view is a real feature and
  should be demonstrable), and enough clustering that the graph layout looks
  like a brain rather than a hairball.
- Content is fictional knowledge about a fictional business, bilingual, in a
  data file — not `messages/*.json`.
- `CerebroPage` and the synthesis panel check `useDemoMode()` and use the
  constructed graph instead of fetching `/api/cerebro/graph` or
  `/api/cerebro/node`.
- **Synthesis (`/api/cerebro/synthesize`) is disabled while demo is on**, with
  an explanation. It reaches the daemon for a real model turn; spending a real
  turn to synthesize invented notes is waste, and the result would read as a
  genuine insight about the business.
- Memory writes (`/api/cerebro/memory`) are likewise disabled while demo is on
  — writing a demo node into the human's real curated markdown is the
  filesystem equivalent of PRP 04's corruption hazard.

---

## Part B — Autonomía (`/autonomia`)

### Ground truth (verified 2026-08-15)

- The **catalog is real product content**, not demo data:
  `src/features/autonomy/data/catalog.json` (business: 8 departments, ~189
  jobs, ~90 blueprints after the software-dev department) and
  `catalog.family.json` (7 departments, 84 jobs, 41 blueprints), each with
  bilingual `copy.*.json`. It ships populated already.
- What is empty on a fresh installation is the **overlay state**:
  `/api/autonomy/state` reads `autonomy_job_state` / `autonomy_job_events`
  (status, notes, `linked_kind`/`linked_ref`/`linked_label`, `catalog`
  column). Every job sits at its default status.
- `useAutonomyState.ts` is the client hook; `AutonomyLinkedKind` is declared
  **twice** (`types/index.ts` and `useAutonomyState.ts`) — a known, deliberate
  duplication recorded in `AGENTS.md`, not this PRP's job to consolidate.
- The module is gated by `installation_modules` (hazard 7), and the mode
  (business/family) is picked in Settings.
- Blueprint coverage is computed by `suggest-blueprint-coverage.ts` against
  the real fleet inventory and `agent_fleet_config.blueprint_ids`.

### Changes

- A demo overlay: a plausible distribution of job statuses across the active
  catalog's departments — enough `live` and `in progress` that the board, the
  radial map, and the coverage view all show real progress rather than a wall
  of `not started`. Include several linked-evidence entries spanning the
  `skill` / `agent` / `cron` / `tool` / `api` kinds, since the `tool`/`api`
  kinds were added specifically to be linkable and have never been
  demonstrated.
- Generated **relative to whichever catalog and mode is active**, not
  hardcoded to business — a demo that only works in one mode is a bug the
  `autonomy-family-mode` epic already paid for once.
- `useAutonomyState` checks `useDemoMode()`, returns the overlay, and skips
  `/api/autonomy/state` entirely. Status changes, notes and links while demo
  is on land in `demoStoreKey('autonomia')`.
- **Blueprint coverage stays real.** It is computed from the actual fleet
  (`agent_fleet_config`), and faking it would misrepresent which agents this
  installation genuinely has. The board's *job* state is demo; the fleet's
  *coverage* is not. Comment this asymmetry at the call site — it is
  deliberate and will otherwise look like an oversight.

---

## Acceptance

- **Cerebro:** demo on renders a populated graph with `MEMORY_ROOT` unset and
  **no request to `/api/cerebro/graph`**; the broken-ref view has something to
  show; synthesis and memory-write are disabled with explanations. Demo off is
  identical to today, including the honest empty state.
- **Autonomía:** demo on shows a progressed board in **both** modes and on
  all three views (board, map, blueprints), with linked evidence of at least
  four different kinds; status edits persist locally and never reach
  `/api/autonomy/state`. Blueprint coverage reads the same values with demo on
  as off.
- With either module disabled, its route still 404s regardless of demo state.
- `resetDemoSurface('cerebro')` and `resetDemoSurface('autonomia')` restore
  pristine state.
- `npx tsc --noEmit`, `npm run test -- --run`, `npm run i18n:lint`,
  `npm run build` clean. `src/features/autonomy/data/index.test.ts` and the
  fleet-seed suite pass unchanged — this PRP adds an overlay, it does not
  touch the catalog.
