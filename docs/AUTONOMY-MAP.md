# Autonomy Map (`/autonomia`)

The Autonomy Map tracks and manages the migration from manual processes to AI-assisted and autonomous systems — for a business **or** a household, on the same board. It answers questions that the `/deck` and `/capabilities` modules don't: *what processes do we have, and which ones are currently running on their own?*

This module provides a bird's-eye view of an organization's (or a family's) workflow automation progress, acting as a live status board for AI adoption rather than just a list of technical agents.

*Naming note: the catalog's former `skills[]` field and the UI's "Skill"
label are now **Agent Blueprint** (`agent-blueprint-taxonomy` PRPs 01-03,
landed) — see `docs/AGENT-TAXONOMY.md` for the full model and decision log.
"Skill" elsewhere in this doc (the `LinkPicker`'s evidence-link kind,
`daemon/skills/` capability packs) is a different, correctly-scoped concept
that epic deliberately did not touch — see AGENT-TAXONOMY.md §3 for why the
two words used to collide. PRP 04 (widening `linked_kind` to `tool`/`api`,
a daemon `query_blueprints` tool) is still pending.*

## Turning it on

The Autonomy Map is disabled by default to keep the interface clean for installations that don't need it.

To enable it, navigate to **Settings → Módulos**. There you will find an option to enable the module and pick its mode:
- **Business**: the full organizational board — 7 departments, 165 jobs, 78 blueprints.
- **Family**: the household board — 7 departments, 84 jobs, 41 blueprints (autonomy-family-mode epic).

Both are fully built, independent catalogs — see "The two catalogs" below for what flipping this actually changes.

## The model

Both catalogs share the same taxonomy — 4 waves, 3 autonomy levels, 5 archetypes — with different content and, for family, a deliberately smaller job count (a household genuinely has fewer distinct processes than a company; see "The two catalogs"):

| | Business | Family |
|---|---|---|
| Departments | 7: Sales, Deals, Marketing, Operations, Intelligence, Customer, Back Office | 7: Home, Money, Food, Health, People & Care, Time & Logistics, Records & Digital |
| Jobs | 165 (137 staged + 28 always-on) | 84 (56 staged + 28 always-on) |
| — by autonomy | autonomous 94, assisted 35, manual 36 | autonomous 30, assisted 20, manual 34 |
| Blueprints | 78 | 41 |

- **Staged jobs** are discrete processes migrated across a maturity ladder (manual → assisted → autonomous).
- **Always-on jobs** are continuous flows — the "human edge" jobs that stay manual on purpose (business: Strategy/Relationships/Quality/Judgment/Taste; family: Care/Judgment/Memory/Values/Presence). These skip the stage column entirely and display in a distinct `AlwaysOnBand` component at the bottom of each department.
- **Blueprints** are named specialist roles — "Billing Manager", "Carpool coordinator". Each staged job is owned by exactly one; always-on jobs own none (`blueprint: null`), since that work stays human by design. See `docs/AGENT-TAXONOMY.md` §2 for how this reading of the catalog was arrived at.

*Note: Whenever counts are displayed on the screen, they explicitly state what they include (and which catalog) so you don't confuse staged vs. always-on metrics, or one mode's numbers with the other's.*

## The two catalogs (autonomy-family-mode epic)

`installation_modules.autonomy.mode` selects which catalog is active, and that one value reaches three layers:

- **The catalog** — `buildCatalog(mode)` (`src/features/autonomy/data/index.ts`) resolves `catalog.json`/`copy.{es,en}.json` for business or `catalog.family.json`/`copy.family.{es,en}.json` for family. `CatalogProvider` supplies whichever one is active to every component under `/autonomia` via `useCatalog()`.
- **Board state** — `autonomy_job_state`/`autonomy_job_events` carry a `catalog` column, so each mode's status/notes/links are scoped and independent (see "Modes and persistence" below). **Flipping the mode does not lose progress** — business state sits untouched while family is active, and is exactly as you left it when you flip back.
- **The fleet** — which `agent_fleet_config` rows and `crons.json` jobs are active on the daemon (see "The fleet's mode" below).

**The finances module's mode is independent of this one (D8)** — see "Modes and persistence" below for the full detail on state scoping, the flip, and the two mode axes.

## Status, notes and the evidence rule

Jobs go through a lifecycle from `not_started` → `in_development` → `live`.

The system strictly enforces an **evidence rule** when marking a job as `live`:
- A job marked `live` **must** be linked to a concrete artifact (an agent, skill, cron, MCP tool, or API route — the last two added by agent-blueprint-taxonomy PRP 04) using the `LinkPicker`.
- If an agent or human attempts to push a job to `live` without a link, they will receive a `422 Unprocessable Entity` error from the API (`PATCH /api/autonomy/state`), *unless* they explicitly supply the `selfReported: true` flag. 
- A `selfReported` live job indicates that the process is running autonomously outside of the platform, and will display a warning hint in the UI. 

This ensures that the progress counters reflect genuine, provable automation.

## Linkage

A job connects to a real skill, agent, or cron via the `LinkPicker` component on the job's drawer — matched against the live `/deck` fleet inventory, never auto-applied, always an explicit binding. `LinkPicker` also has a manual-entry section for `tool` (an MCP tool) and `api` (an API route): neither has a fleet inventory to browse (PRP 04), so a human types the ref/label directly instead of picking from a list.
- Once linked, the `linkedLabel` is denormalized and saved on the state row so that members (who cannot load the full Deck inventory due to RLS) can still see what artifact is powering the job. 
- Note that if an artifact is renamed in `agent_fleet_config` or `skills/`, the `linkedLabel` can go stale. The `CoverageView` includes a drift signal to detect missing references. A manually-entered `tool`/`api` link has no live source to drift-check against at all — its label is just whatever was typed.

### The fleet's mode (autonomy-family-mode PRP 06)

`agent_fleet_config.mode` and each cron job's `mode` field in `crons.json` are
both nullable `'business' | 'family'` columns/fields. **`NULL` means the
artifact runs in every mode** — and every artifact that existed before this
epic (3 agents: `operator`, `assistant`, `events-scout`; all 5 crons) is
`NULL`, on purpose. They're household-flavoured (`assistant` carries
`finance-analyst`, `events-scout` carries `local-events-scout`), but they were
authored and have been running under `autonomy.mode = 'business'` (the
default) since before family mode existed. Tagging them `family` would have
deactivated the entire fleet the moment business mode is active — the
migration that added these columns writes **no backfill statement** for
exactly this reason (`add column` with no default already leaves every
existing row `NULL`).

Practically: this means the *existing* fleet already runs in both modes, and
its finance/events skills are what light up family mode's Money and Time &
Logistics coverage on day one. Only artifacts authored *after* this epic
should carry a non-null `mode`, and only where a real mode-specific reason
exists. `GET /api/openclaw/agents-config` filters active agents by mode (with
a guard: a filter that would exclude every agent falls back to the unfiltered
set rather than collapsing to the daemon's single synthesized default); the
cron scheduler skips — never deletes or rewrites — a mode-mismatched job's
schedule, so `crons.json`, pause state, and run history all survive a flip
untouched.

## The MAP view

`/autonomia?view=map` is a second way to browse the same catalog as the
board — a two-state zoomable polar wheel instead of a lane grid.

- **`sky`**: all 7 departments as constellations arranged around a fixed
  centre. Scrolling in (or clicking a hub) dives into the focused
  department; the wheel itself rotates rather than the camera panning, so
  the centre never moves.
- **`fan`**: one department exploded into a 182° arc, jobs grouped by
  function and laid out across 3 concentric rings. Scrolling out below a
  threshold rises back to `sky` — one continuous gesture crosses the whole
  hierarchy, and diving into a department computes a scale that fits the
  fan to the actual panel size rather than assuming a fixed zoom level
  happens to fit.
- **Encoding is inverted from the board's**: here fill *weight* carries
  autonomy level (solid = autonomous, outlined = assisted, dim = manual)
  and colour marks *department* — the opposite of the board's colour-by-
  autonomy-level convention. Read it as a different lens on the same data,
  not a second source of truth: status/notes/linkage all come from the
  same `autonomy_job_state` rows the board writes and read through the
  same `useAutonomyState` hook.
- **Only staged jobs appear** (137 of 165 for business, 56 of 84 for family),
  matching the sky constellations and the fan 1:1. Always-on jobs carry no
  `ladder`/`how_to_run`/`replaces` by catalog invariant, so there is no
  progression for them to show on a surface built around climbing an
  autonomy ladder — the board's `AlwaysOnBand` is where those 28 live
  instead (in either catalog).
- Clicking a job opens the same `JobDrawer` the board uses. Clicking a
  selected job's sprouted blueprint dot jumps to the Blueprints catalog with
  that blueprint's drawer open (`?view=blueprints&blueprint=<id>`), though it
  lands on the Blueprints catalog's own default state rather than restoring
  the exact map position — the map has no `?dept=` deep-link support (yet)
  to return to. A job owns at most one blueprint now (agent-blueprint-
  taxonomy PRP 01), so this sprouts a single dot, not the arc of dots an
  earlier version of this page showed.

## The Blueprints catalog

`/autonomia?view=blueprints` lists the active catalog's canonical blueprints
(78 for business, 41 for family), grouped by department, searchable, and
cross-referenced against two independent sources:

- **Job-derived status** — a blueprint reads "planned" if some job it owns
  is `in_development`, "deployed" if some job it owns is `live`. Built from
  `autonomy_job_state`, so it is RLS-visible to a `member` session the same
  way the board is. This is the one path that can reach "deployed" today —
  it's real evidence, since a job only reaches `live` via an explicit
  `LinkPicker` link (or a flagged `selfReported: true`).
- **Explicit fleet declaration** (PRP 03) — the other path to "deployed".
  An owner can declare, from Settings → Agents, which catalog blueprints an
  agent is built from (`agent_fleet_config.blueprint_ids text[]`, a
  checkbox grid sourced from the active catalog's blueprint list, filtered
  to the agent's own `mode` if it has one). A hit here is real evidence — a
  human said so — full stop, no token-overlap involved. Fetched separately
  from the fleet inventory below (`GET /api/settings/agents`, not the
  daemon's own inventory view, since `blueprint_ids` is a pure app-side
  coverage concern the daemon has no reason to know about).
- **Fleet inventory (suggestions only)** — the live Deck inventory
  (`GET /api/deck/overview`, owner/admin only — a `member` session never
  calls it, since the endpoint would 403 anyway), matched against each
  blueprint's name/id. **Nothing from this source reaches "deployed"** —
  an exact name match against a Deck skill, or an id listed in an agent's
  own configured `skills` array (`agent_fleet_config`), used to count as
  strong evidence pre-PRP-02, but neither is a human declaring "this agent
  is built from this blueprint," only a name/id coincidence; that
  declaration is exactly what the explicit path above now captures
  properly. Every inventory match — exact or fuzzy — caps at "planned":
  "something similar exists, not yet confirmed." Crons have no
  configured-skills field to check at all, so a cron match can only ever
  land on "planned".
- A blueprint with **no fleet inventory to check at all** — a `member`
  session, or the daemon offline for an owner/admin one — does not silently
  read as "unfulfilled". The UI shows "No fleet data" instead, since an
  absent inventory is not evidence of absence.
- `getBlueprintDepartment()` assigns each blueprint to the *first* job that
  references it; a handful of blueprints in each catalog are referenced by
  jobs in more than one department (4 of business's 78, 2 of family's 41 —
  `budget-analyst` and `reminder-dispatcher`, both deliberately kept few per
  catalog), so those cards sit under a somewhat arbitrary heading — not
  worth a schema change for that few.

This matching lives in
`src/features/autonomy/lib/suggest-blueprint-coverage.ts` (renamed from
`match-skill-coverage.ts` by PRP 02, and its own module comment now says so
explicitly rather than presenting a guess as fact), separate from
`src/features/autonomy/lib/suggest-links.ts` (the board's own job→artifact
suggestion scorer, from the completed `autonomy-map` epic). Reconciling the
two into one scorer is a reasonable future cleanup, not a required one — but
two independent implementations of "does this text look like that text" will
drift from each other over time.

## Operating it as an agent

The daemon exposes four MCP tools via `/api/openclaw/action` to interact with the catalog:

| You want to | Do this |
|---|---|
| Query the catalog | Use the `query_jobs` tool with `{ department?, autonomy?, status?, presentation? }`. If the user wants to see what to migrate, filter by `presentation: "staged"`. For background tasks, use `presentation: "always_on"`. Each job in the response now carries its owning `blueprint: { id, name } \| null` (agent-blueprint-taxonomy PRP 04). |
| Update a job's progress | Use the `update_job_status` tool with `{ jobId, status, notes, selfReported }`. To push a job to `live` without a linked artifact, you **must** pass `selfReported: true`. |
| Link a job | Use the `link_job` tool with `{ jobId, link: { kind: "agent"\|"skill"\|"cron"\|"tool"\|"api", ref, label } }`. `kind: "agent"\|"skill"\|"cron"` are validated against the live `/deck` fleet inventory before persisting; `"tool"`/`"api"` (PRP 04) have no fleet inventory to check against, so they're accepted as given — the same manual-entry path a human uses from the job drawer's `LinkPicker`. |
| Query blueprints (agent-blueprint-taxonomy PRP 04) | Use the `query_blueprints` tool with `{ department? }`. Returns each blueprint's id/name/department, the job ids it owns, and which `agent_fleet_config` rows declare it via `blueprint_ids` (`builtByAgents: { id, name }[]`) — real fleet data, not the fuzzy suggestion `/autonomia?view=blueprints` falls back to when nothing's declared. |

*If the module is turned off in Settings, all tools correctly return a soft "Module disabled" response (`404`) instead of a `403 Forbidden` error, so the agent can report its absence naturally.*

## The catalog

The job definitions are stored entirely in code, not in the database. Each mode has its own source-of-truth pair:
- Business: `src/features/autonomy/data/catalog.json` (structure) + `copy.{en,es}.json` (prose & translations).
- Family: `src/features/autonomy/data/catalog.family.json` (structure) + `copy.family.{en,es}.json` (prose & translations).

Same `RawCatalog` shape for both — no schema difference between the two. `buildCatalog(mode)` picks the pair.

**Modifying a catalog:**
To change a description, edit the relevant `copy.*.json` file(s), run `npm run validate:autonomy` to ensure structure matches translations **for both catalogs**, and open a PR.

**Changing an ID:**
Changing a job `id` is a breaking change because the database (`autonomy_job_state`) tracks progress by `jobId`. If you rename an ID, the old state row will be orphaned and the job will reset to `not_started`. Job ids are namespaced by department (`money--…` vs `sales--…`), so this never collides across the two catalogs — see "Modes and persistence" for why that matters for state scoping too.

## Modes and persistence (autonomy-family-mode PRP 05)

`autonomy_job_state` and `autonomy_job_events` carry a `catalog` column
(`business` | `family`, default `business` — every pre-existing row was
written under business, the only catalog that has ever shipped). `GET
/api/autonomy/state` filters by the active catalog, so the inactive mode's
progress never ships to the browser; `PATCH` stamps `catalog` on both the
state row and its event row, using the same `getActiveCatalog()` resolution
already used to reject a job id that doesn't belong to the active catalog.

The column is deliberately **not** part of the primary key — job ids are
namespaced by department (`money--…` vs `sales--…`) and therefore already
globally unique across both catalogs, so `(catalog, job_id)` would guard
against a collision that cannot occur. If a future third catalog ever reused
an id, that would be the moment to revisit this; don't pre-build for it.

**Flipping the mode.** Settings → Módulos calls `router.refresh()` after a
successful mode/enabled change, which re-renders `/autonomia`'s server
component with the new module state — `CatalogProvider` receives the new
`mode` prop and every `useCatalog()` consumer re-renders with the right
catalog. This covers the same browser tab (e.g., navigating back to
`/autonomia` after changing the mode in Settings). It does **not** reach a
*different, already-open* browser tab still showing the old mode — there is
no cross-tab signal (no `BroadcastChannel`, no polling, no websocket) in
this design, and building one is out of this PRP's scope. That tab updates
on its own next navigation or manual reload, same as any other Next.js app.

**Multi-worker cache invalidation — documented, not fixed.**
`getModuleStates()` (`src/lib/modules.ts`) caches in a **module-level
variable** with a 30 s TTL, and `invalidateModulesCache()` clears only the
process that handled the write. With more than one Next server worker or
container, the other workers keep serving the old mode for up to 30 s after
a flip. Today this deploys as a single container (`DEPLOY.md`), so it is not
a live defect — but it is the first thing to revisit if that ever changes to
a multi-worker topology (cross-process invalidation, e.g. via a Postgres
`LISTEN/NOTIFY` or a shared cache, would be the fix at that point).

**The two mode axes are independent (D8).** `installation_modules` carries a
separate `mode` for `finances` (`family` | `business`) and for `autonomy`.
An installation can legitimately run `finances = business, autonomy =
family` or any other combination — they answer different questions (how
money is modelled here vs. what this org's automation ladder looks like).
The autonomy mode governs **only** which catalog `/autonomia` renders and
which fleet artifacts are active (PRP 06) — it never touches finances.

## Maintenance

If job IDs are removed or renamed in a catalog, their corresponding state in the database becomes an orphan. Filter by `catalog` too, since "all current catalog IDs" means a different list per mode:
```sql
SELECT state.job_id
FROM autonomy_job_state state
WHERE state.catalog = 'business' -- or 'family'
  AND state.job_id NOT IN (/* list of all current IDs for that catalog */);
```
Progress events are tracked immutably in `autonomy_job_events`. The `actor_id` allows distinguishing human actions from agent actions (if `null`, it was updated by an agent). 

If a linked artifact is renamed in the fleet, the `linkedRef` pointer becomes invalid. The `CoverageView` highlights broken links, and they can be cleared via the UI or the `link_job` tool (passing `unlink: true`).

## What this is not

- **No `?dept=` deep-link on the MAP view yet**: a blueprint's "View on Map" link from the Blueprints catalog lands on the map's default sky view, not the exact department/job it came from — the map has no support for restoring a specific department from the URL.
- **No custom jobs**: The catalog is static and curated; users cannot create their own job definitions via the UI.
- **Licensing**: The structural inspiration stems from a public reference, but **all shipped prose is completely original**. The `docs/skilltree-reference/` directory contains build-time briefs used during drafting and must **not** be deployed to a client installation.

## Connected Action evidence

An Action may be linked as existing `tool` evidence for a job. Known active
Actions use their current safe friendly label; manual tool/API evidence remains
available for anything outside the catalog. Linking evidence never changes a
job's autonomy state or marks it live automatically. A revoked or inactive
Action is shown as drift and should be repaired from Capabilities →
Integrations, not reconfigured from the map.

## Dapta equipment and remote MCP tool evidence (dapta-mcp-integration PRP 06)

A small, code-owned table (`src/features/autonomy/data/equipment/dapta.ts`,
validated against the real catalog and `DAPTA_TOOL_POLICY` by its own test)
maps 12 business Blueprints to the Dapta capability packs they need. Family
mode has no mapping yet — inventing one without a real use case would make
the board less honest than showing none. This is deliberately separate
bookkeeping from "coverage" above: connecting/configuring/equipping Dapta
never changes `suggestBlueprintCoverage()`'s status or the hiring report. A
green "Equipped" badge is not evidence a workflow runs autonomously.

Five states, evaluated per mapped Blueprint in its drawer's Equipment
section (`BlueprintEquipmentSection.tsx`, state machine in
`lib/blueprint-equipment.ts`): **Not connected**, **Connected — needs
configuration**, **Configured — not granted**, **Equipped**, **Needs policy
review** (drift flagged the saved configuration for re-review). A member
session sees the same five states through a role-filtered read
(`GET /api/autonomy/mcp-equipment` — the one MCP-connection endpoint a
member can reach, trimmed to connections/tools reachable through an agent
visible to their role) rather than the owner/admin-only `useDaptaConnection`
signal the drawer also layers in when available; a member never sees Connect/
Configure CTAs or raw Dapta internals. **Equipped**'s agent names each carry
their own effective tool count now (`agent-mcp-equipment` epic, PRP 06 —
`DeckMcpConnectionInfo.effectiveToolCountByAgentId`, PRP 05's addition), not
just a bare yes/no — still never treated as fulfilment evidence, the same
honesty rule this section has always held for the state itself.

The create and hire/review flows (`AgentEquipmentPicker.tsx`, shared by
`NewAgentForm.tsx` and `AgentReviewEquipment.tsx` — replacing the
Dapta-only `AgentReviewDaptaEquipment.tsx` as of the `agent-mcp-equipment`
epic) show the same Dapta mapping for the blueprint a draft was hired from
as a pre-ticked, not-yet-saved suggestion, alongside every other active MCP
connection at real tool-level granularity — not just Dapta, and not just
whole-connection grants. Saving calls `PUT /api/settings/agents/[id]/equipment`,
itself built on the same add-one-grant RPC (`equip_agent_mcp_connection`,
now tool-grant-aware) that adds a connection to this agent's
`mcp_connection_ids` (optionally narrowed to specific tools via
`mcp_tool_grants`) without touching any other agent's grant or the
connection's own selected tools — never the full-replace path the
configuration modal itself uses. Hiring never connects, configures, or
activates a connection on the owner's behalf; saving equipment is the one
explicit mutation this screen adds.

`LinkPicker` gains a **Remote MCP Tools** section (any active, granted,
non-restricted tool, by construction — a restricted tool is never mounted at
all) alongside the existing Skills/Agents/Crons/Actions ones, storing the
qualified tool name (e.g. `mcp__dapta__get_call_analytics`) as `linked_ref`
under the existing `'tool'` `linkedKind` — no new kind, no migration.
`suggestLinks()` also boosts a job's Dapta-equipment-mapped tool to the top
of its suggestions, but only when that tool is actually granted right now;
a mapped-but-unavailable tool is never suggested. `CoverageView` extends its
drift check to this overloaded `'tool'` kind: a `mcp__`-prefixed ref counts
as drifted when the connection or that specific tool is no longer granted
(inactive connection, reconfigure, or drift-driven removal), surfaced as a
warning, never auto-unlinked or auto-demoted. A granted tool with zero
invocations is reported separately as "not observed yet" — still valid
configured evidence, just no runtime proof recorded so far.

Capabilities' MCP tab honors a small deep-link contract on top of its
existing `mq`/`mcat` search/category params: `?provider=dapta` scrolls to
and highlights the Dapta card; `?configure=dapta` opens its configuration
modal once (only while connected); repeated `?pack=<id>` and `?agent=<id>`
become unsaved suggestions inside that modal; `?return=blueprint:<id>`
returns to the exact Blueprint drawer after a successful save. An unknown
provider, pack id, or agent id degrades safely to the ordinary MCP tab
rather than erroring — never a credential or tool input in the URL.
