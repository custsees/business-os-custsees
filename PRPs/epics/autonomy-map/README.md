# Epic: Autonomy Map — the AI rollout board for businesses

> **Status: 🚧 IN PROGRESS (updated 2026-08-01).** Written from the owner's ask:
> bring the SkillTree-style capability map (`docs/skilltree-reference/`) into
> this app as a **business-only module** — a browsable map of AI jobs-to-be-done
> across departments, showing which ones this installation actually runs.
> Families turn it off; the existing surfaces are untouched.
>
> Phase 0 discovery is complete (below). All 14 open decisions were taken with
> the owner before a line of this was written, per the reference's §11 working
> agreement. **D0 (the name) is resolved by implementation: `Autonomía` /
> `/autonomia` / module id `autonomy` — shipped and merged in PRP 01.**
>
> **Progress: PRPs 01-03 merged to `main` (PRs #23-#25). PRP 04 and PRP 05 are
> implemented and pushed (PRs #26, #27) but not yet merged** — each PRP in this
> epic ships as its own PR per the house "one PR per phase" convention, merged
> only after the owner reviews it (this repo runs the owner's real family
> installation, so `main` only ever contains reviewed work). See each PRP file's
> own status line for exactly what's verified and what still needs a live
> browser check. PRPs 06-08 (fleet linkage, agent API, docs/a11y/QA) are written
> but not started.

Today this app knows *what it does* — a fleet of agents, three skills, a handful
of crons, a board of tasks. It has no answer to **"what else could it be doing,
and how far along are we?"** The Command Deck shows the territory; nothing shows
the map. This epic adds the map: 7 departments × 165 jobs × 3 autonomy levels ×
4 rollout stages, with each job optionally linked to the real skill, agent or
cron in *this* installation that implements it — so "live" is a fact you can
click through to, not a checkbox someone ticked.

---

## Phase 0 — Discovery (reference §2, completed 2026-07-31)

### 2.1 Stack and conventions

| Question | Answer |
|---|---|
| Language / framework | TypeScript **strict**, Next.js App Router (`next.config.ts`), React 19, npm workspaces (`daemon/` is the second) |
| Styling | **Tailwind v4** + a semantic token layer in `src/app/globals.css` (`bg-card`, `text-muted`, `border-border-subtle`, `solid-card`, `nav-item`, `btn-primary`…). Light + dark, both shipped |
| Component model | **Feature folders**: `src/features/<x>/{components,hooks,lib,types}`. Routes in `src/app/(main)/<x>/page.tsx` are thin wrappers |
| Shared chrome | `src/shared/components/` — `Modal`, `toast` (`useToast`, PRP 15), `SidebarNav` |
| i18n | **next-intl**, `es` default + `en`. `useTranslations()` / `getTranslations()`, catalogs in `src/messages/{es,en}.json`. `npm run i18n:lint` enforces no literal JSX text, with an allowlist of not-yet-migrated surfaces in `scripts/i18n-lint.mjs` |
| Tests | `npm test -w daemon` (daemon only). App side has **no test runner** — "done" is `npm run typecheck` + `npm run build` + `npm run i18n:lint` + manual QA. See "Testing gap" below |
| Migrations | `supabase/migrations/`, append-only, idempotent (`if not exists`, guarded policies), never edit an applied one |

### 2.2 Routing, shell, auth

- Routes declared by folder under `src/app/(main)/`; the group layout supplies
  the sidebar + header automatically — a new page inherits the shell for free.
- Nav entries are **two** lists in `src/shared/components/SidebarNav.tsx`:
  `NAV_LINKS` (working surfaces) and `BOTTOM_LINKS` (config/consult, PRP 25).
  Entries carry an optional `module` key that hides them per installation.
- Roles `owner` / `admin` / `member`, gated per route in
  `src/lib/permissions.ts` (`ROUTE_PERMISSIONS`, sync, no DB). Unknown routes
  default to **owner-only** — a new route is invisible until registered.
- API auth helpers: `src/lib/role-auth.ts` → `hasSession()`,
  `isOwnerOrAdmin()`, `isOwnerSession()`. Server-to-server uses Bearer
  `OPENCLAW_GATEWAY_TOKEN`.
- **Rail-shell pattern exists twice**: `DeckShell.tsx` and the `/finanzas`
  shell — horizontal scrollable strip on mobile, vertical rail on desktop,
  `?view=` URL param, no drawer state. The family-finance epic deliberately
  copied rather than extracted ("two consumers don't justify the
  abstraction"). This epic is the third consumer and **still copies** — see
  "Deliberate non-goals".

### 2.3 Data layer

- Supabase Postgres. Browser reads via the anon client under RLS; anything
  owner-scoped goes through an API route using `createServiceClient()`.
  **The Tauri desktop build has no browser session**, so owner data must always
  flow through server-side API routes.
- No query library — data hooks are hand-rolled `useEffect` + `fetch` per
  feature (`useDeckOverview`, `useInstallationModules`, …).
- Per-user preferences today: `profiles` columns (e.g. `locale`). There is **no
  generic per-user KV**, and no `localStorage`-backed app state worth copying.

### 2.4 Existing jobs in our system — the critical unknown, RESOLVED

**There is no jobs/processes table. Nothing to reconcile.** Verified by
walking every migration and every `src/features/*`. The §9 "job reconciliation"
risk — the highest-rated risk in the reference — **does not apply to this
repo.** What exists instead is the evidence layer:

| Ours | What it is | Where | Count today |
|---|---|---|---|
| Skills | runnable `SKILL.md` + `skill.json` | `daemon/skills/` | **3** (`finance-analyst`, `local-events-scout`, `statement-ingestion`) |
| Agents | the fleet, Supabase-backed | `agent_fleet_config` (PRP 13) | installation-defined |
| Crons | declarative scheduled jobs | `daemon/crons.json` | installation-defined |
| Tasks / Projects | **human** work items | `tasks`, `projects` tables | not jobs-to-be-done |
| Integrations | Todoist, Google Calendar, Telegram, local-events, finance docs | `/capabilities` | 5 real |

All three of the first row are already inventoried in one place:
`GET /api/deck/overview` → `DeckInventory { skills[], agents[], crons[], sessions[], toolUsage[] }`
(`src/features/deck/types/index.ts`). That endpoint is the linkage source.

**Field mapping, canonical → ours:**

| Canonical field | Ours | Verdict |
|---|---|---|
| `job.id`, `department`, `group`, `name`, `wave`, `stage`, `presentation`, `archetype` | — | **missing-in-ours** (new reference content) |
| `job.autonomy` / `current_rung` | — | **missing-in-ours** — closest analogue is "does a cron run it unattended?", which is inferable but not stored |
| `job.skills[]` | `DeckSkillInfo.name` | **derived** — no id overlap; linkage is authored, never matched on names (§4) |
| `job.tools[]` | `DeckAgentInfo.tools[]` (daemon tool ids) | **derived**, different vocabulary entirely |
| `job.what_it_does` / `replaces` / `ladder` / `how_to_run` | `DeckSkillInfo.description` + `prompt` | **missing-in-ours** |
| — | `invocations`, `lastInvokedAt`, `sessions`, `lastRun`, `lastStatus` | **missing-in-theirs** — real usage data the original has no concept of. This is the asymmetry the epic exploits |

**Overlap between our 3 skills and the 165 seeded jobs: plausibly 3–5 jobs**
(`finance-analyst` ↔ Back Office/Reporting; `statement-ingestion` ↔ Back Office/
Records; `local-events-scout` ↔ Intelligence/Monitoring). Small enough that
matching is a human's 10-minute job, not an algorithm's.

### 2.5 Recommendation → what the owner decided

Data strategy: **§4 option B, reference-plus-overlay, with fleet linkage.**
Nothing blocks progress. Two conflicts with the original's design, both
resolved in our favour per §6/§11.3: its dark-first ivory/copper/dot-grid
language is replaced by our token system, and its `localStorage` per-browser
state becomes per-installation Supabase state.

---

## Locked decisions (agreed with the owner, 2026-07-31)

| # | Decision | Choice |
|---|---|---|
| D1 | Scope | **CHART first.** MAP (sky + fan, polar layout, zoom-as-navigation) is deferred to its own epic with a separate go/no-go — reference §7, §9 |
| D2 | Data strategy | **Reference + overlay with fleet linkage** (§4 option B). 165 jobs ship read-only; a per-installation table carries status, notes and a link to the real skill/agent/cron |
| D3 | Content | **Rewritten in our own words, `es` + `en`.** Structure kept (7 departments, 4 stages, 3 levels, the ladder), all prose regenerated. No third-party copy ships in a white-label product — closes reference §9's licensing risk |
| D4 | Module gating | **Default OFF**, with `mode: 'business' \| 'family'`. `business` is built; `family` is a reserved value with a documented sketch, exactly how finances treated `business` |
| D5 | Placement | **New top-level route + sidebar entry**, rail-navigated. Not a tab inside `/capabilities` or `/deck` — it answers a different question ("what could be") than either configure-the-fleet or observe-the-fleet |
| D6 | State ownership | **Per-installation, shared.** One board, one truth, one progress counter. Notes included — "why is this still manual?" is the most valuable thing on a card and must be shareable |
| D7 | Extensibility | **Fixed seed now.** Custom jobs/departments are an explicit follow-up PRP, not this epic |
| D8 | Roles | **owner + admin write, `member` read-only.** A read/write split no other surface has; small and correct — the roadmap is the most shareable screen in the product |
| D9 | Linkage | **Authored link + suggested candidates.** The system proposes matches from the live Deck inventory and **never applies one silently** (§4's rule for fuzzy matching, applied to a different join) |
| D10 | Agent | **Full operability**: `query_jobs` / `update_job_status` / `link_job` on `/api/openclaw/action`, plus a "build this job" action that hands a job's spec to the agent to draft the implementing skill/cron |
| D11 | Design | **Our tokens, their encoding relationships.** Preserve: lanes darken as autonomy rises; department colour never encodes state; the ladder is the hero component. Only new tokens are the 7 department accents |
| D12 | Seed storage | **Versioned JSON in the repo + a build-time validator.** Only overlay state hits Supabase. A copy fix is a diff, not a migration |
| D13 | Content production | **Dedicated PRP, generated and reviewed department by department** (7 batches), in parallel with the view work |
| D14 | `/board` bridge | **Yes** — moving a job to `in_development` can create a board project; the "build this job" action files its work as tasks under it (`docs/PROJECTS.md`) |

### D0 — Naming (OPEN, owner confirms before PRP 01 merges)

Route, sidebar label (`es`/`en`), and `ModuleId` all derive from one choice.
Today's nav reads: Chat · Deck · Board · Canvas · Cerebro · Finanzas —
then Capabilities · Calendar · Ajustes. Mixed languages already, all short.

| Candidate | Route | es / en label | `ModuleId` | The case for it |
|---|---|---|---|---|
| **Autonomía** *(recommended)* | `/autonomia` | Autonomía / Autonomy | `autonomy` | Names the axis the whole board encodes (manual → assisted → autonomous). One word that explains the visual. Reads as a maturity map, which is what it is |
| Rollout | `/rollout` | Rollout / Rollout | `rollout` | The source's own framing ("ROLLOUT ORDER", "the AI rollout"). Short, identical in both languages; vaguer in Spanish |
| SkillTree | `/skilltree` | SkillTree | `skilltree` | Instantly matches the reference material. It is also someone else's product name, sitting in your sidebar and your module registry |
| Automatización | `/automatizacion` | Automatización / Automation | `automation` | Most literal. Long word in a narrow sidebar, and it undersells the human-led half of the board |

Everything below is written against **`autonomy` / `/autonomia`**; if the owner
picks differently it is a find-and-replace before PRP 01 lands, and nothing
else in this epic changes.

---

## Verified ground truth (what exists — reuse, don't rebuild)

- **Module gating needs no schema change.** `installation_modules` already
  exists and `src/lib/modules.ts` keys its `DEFAULTS` map **per module** — a
  default-off module is a one-line entry (`{ enabled: false, mode: 'business',
  settings: {} }`), not a mechanism change. The migration's "absent row means
  enabled" comment describes finances' default, not the table's semantics.
  `requireModule()` already throws the 404-shaped error, and `useModules()` +
  the `module` key in `NAV_LINKS` already hide a nav entry.
- **Settings → Módulos renders any registered module automatically**
  (`ModulesSection.tsx` maps `modules`), so the toggle appears with zero
  Settings code — only new `settings.modules.names.*` / `descriptions.*`
  message keys. The mode select is currently hardcoded to `moduleId ===
  'finances'`; adding a second module with modes means generalizing that one
  condition.
- **Deck inventory** is the linkage source: `GET /api/deck/overview` (session,
  owner/admin) → `skills[] { name, description, category, tools, source,
  usedByAgents, invocations, lastInvokedAt }`, `agents[]`, `crons[] { id,
  label, schedule, status, lastRun, lastStatus }`. Offline daemon ⇒
  `daemonOffline: true` with `inventory: null` — the UI must say "couldn't ask",
  never render it as "nothing there" (the honesty rule from PRP 25/26).
- **Projects** (`docs/PROJECTS.md`, PRP 16): `projects` table, and
  `create_project` / `query_projects` / `update_project` already exist as
  `/api/openclaw/action` cases (`route.ts:602-610`). Task actions accept a
  `project` name.
- **Rail shell**: `src/features/deck/components/DeckShell.tsx` — copy the
  pattern, `?view=` param, `useDeckParams` idiom.
- **Modal + toast**: `src/shared/components/Modal.tsx`, `.../toast` (PRP 15).
- **Reference pack**: `docs/skilltree-reference/skilltree-reference/` —
  `CLAUDE_CODE_BUILD_REFERENCE.md` (schema §3, strategy §4, contracts §5),
  `skilltree_chart_rebuild_spec.md` + 20 screenshots (CHART),
  `skilltree_map_rebuild_spec.md` + 17 screenshots (MAP, deferred),
  `skilltree_jobs_canonical.json` (165 jobs / 78 skills / 7 departments).

### Testing gap (be honest about this)

The reference's §8 PRP template and §10 definition-of-done assume a test
runner. **The app half of this repo has none** — only `daemon/` has
`npm test -w daemon` (node:test). Rather than introduce a test framework as a
side effect of this epic, the data layer (PRP 02) ships its validator as a
**runnable node script** (`scripts/validate-autonomy-catalog.mjs`) wired into
`npm run typecheck`-adjacent CI usage, asserting every §3 invariant and fixture
count. That gives the reference's acceptance criteria real teeth without a
framework decision this epic isn't entitled to make. If a runner lands later,
the assertions port directly.

---

## Architecture in one paragraph

A **versioned catalog** ships in the repo as product content:
`catalog.json` holds structure (ids, department, group, wave, stage, autonomy,
presentation, archetype, skill refs) and `copy.{es,en}.json` hold prose keyed
by job id — split so the fixture counts live in one file and translation can
land incrementally without touching structure. A build-time validator enforces
reference §3's five invariants and the verified totals. **Supabase holds only
the overlay**: one `autonomy_job_state` row per job this installation has
touched (status, notes, link to a real skill/agent/cron, optional
`project_id`), plus an append-only `autonomy_job_events` trail so "when did
this go live" survives. The route `/autonomia` is rail-navigated and gated by
`installation_modules` (default off, `mode: business`), readable by every role
and writable by owner/admin. The **CHART view** renders the 3 × 4 matrix with
our tokens, the always-on jobs in an explicit band rather than the original's
silent stage-faking. Linkage suggestions come from `GET /api/deck/overview` and
are always confirmed by a human. The agent operates the whole thing through
`/api/openclaw/action`, and "build this job" hands a job's spec into a chat
turn that can create a board project and draft the implementing skill.

---

## Architectural invariants (the rules that keep this correct)

| Invariant | Why | Where |
|---|---|---|
| **Every filter states its `presentation` intent explicitly** — no accessor silently includes or excludes `always_on` | This is the bug that caught the source: its own summary copy has wrong counts on **three of seven departments** because always-on jobs live in a second array. `getJobs()` includes them by default; every exclusion is a named argument and a fixture count | PRP 02 |
| **The catalog is read-only at runtime** — no API writes to it, no migration seeds it | Keeps re-import idempotent by construction (§4). Overlay rows reference jobs by id and are orphan-tolerant: a job id that vanishes from the catalog shows as "referencing a job that no longer exists", never a crash | PRP 02 / 04 |
| **A suggested link is never an applied link** | A wrong match between "our finance-analyst skill" and one of four plausible Back Office jobs poisons trust in the whole board — the same failure mode §4 warns about for job matching | PRP 06 |
| **`live` requires evidence or an explicit override** — marking a job live with no linked artifact prompts once and records that it was a self-report | Otherwise the progress counter measures optimism. The board's entire value is that its number is true | PRP 04 / 06 |
| **Always-on jobs are never assigned a stage** | Placing them in stage columns to fill the grid is the original's implicit lie; ours get their own labelled band inside the human-led lane | PRP 05 |
| **Department colour never encodes state** | Reference §6/§11.5 — the encoding relationship is the part worth preserving, and reusing the accent for status breaks it silently | PRP 05 |

---

## PRPs (phases — each leaves the system runnable)

| # | PRP | Status | Delivers |
|---|---|---|---|
| 01 | [Module, route & rail shell](01-module-route-shell.md) | ✅ Merged (PR #23) | `autonomy` module registered **default-off** with `business`/`family` modes, `/autonomia` route + nav entry + role gate (member read, owner/admin write), rail shell with `?view=`, i18n namespace, Settings toggle. No data yet — an honest empty shell |
| 02 | [Canonical data layer](02-canonical-data-layer.md) | ✅ Merged (PR #24) | `catalog.json` + `copy.{es,en}.json`, typed accessors, the build-time validator enforcing reference §3's invariants and every fixture count (165/94/35/36, 137/28, 78, 7, per-department) |
| 03 | [Catalog content, es + en](03-catalog-content-es-en.md) | ✅ Merged (PR #25) | The rewritten prose for all 165 jobs and 78 skills in both locales, generated and reviewed department by department. Closes the §9 licensing risk |
| 04 | [Overlay state & progress](04-overlay-state.md) | 🟡 PR #26 open | `autonomy_job_state` + `autonomy_job_events` tables, `/api/autonomy/*` routes, status + notes + the progress counter, per-installation and shared, owner/admin write. Verified live against the real Supabase project; session-based role checks (owner/admin/member) not yet click-tested in a browser |
| 05 | [CHART view](05-chart-view.md) | 🟡 PR #27 open | The board: stage ribbon, 3 autonomy lanes, job cards (accordion), detail drawer with the **ladder**, always-on band, search-by-dimming, department tabs, legend — in our design system. Verified by typecheck/build only — no browser session was reachable in the implementing sandbox, so nothing has actually been *seen* rendering yet |
| 06 | [Fleet linkage](06-fleet-linkage.md) | ⬜ Not started | Link a job to a real skill/agent/cron, with suggested candidates from the Deck inventory, live usage stats on the card, and the evidence rule for `live` |
| 07 | [Agent API & board bridge](07-agent-api-board-bridge.md) | ⬜ Not started | `query_jobs` / `update_job_status` / `link_job` on `/api/openclaw/action`, an `autonomy-map` skill, "build this job" → board project + seeded tasks |
| 08 | [Docs, a11y & QA](08-docs-qa.md) | ⬜ Not started | `docs/AUTONOMY-MAP.md`, AGENTS.md/README updates, keyboard/focus/reduced-motion pass, both themes, both locales, mobile, end-to-end QA |

**Order and why:** 01 unblocks everything (nothing renders without the route
and the module). 02 unblocks 04, 05, 06, 07. **03 runs in parallel with 04–06**
— the views build against the validated structure and whatever copy exists,
which is why the split in D12 matters. 05 needs 02 + 04 (a board with no status
is a poster). 06 needs 05 (the link UI lives on the card and in the drawer).
07 needs 04 + 06 (the agent writes the same state a human does, and "build
this" is meaningless before linkage exists). 08 closes.

01 and 02 have no dependency on the content work and can ship the same day.

## Ship pipeline per phase (same as the command-deck and family-finance epics)

1. Branch off `main` → implement → `npm run typecheck` (app + daemon),
   `npm run i18n:lint`, `npm run build`, `npm test -w daemon`,
   `node scripts/validate-autonomy-catalog.mjs`.
2. Per-phase QA per the PRP's acceptance section.
3. Commit → push → PR to origin (`pedrod2g/business-os-pedrod2g`).

---

## Deliberate non-goals (what a reviewer should not expect)

- **The MAP view.** Sky/fan, polar layout, pan/zoom-as-navigation, the
  knowledge-base hub, the star field, the skill reader. Deferred to its own
  epic per D1 and reference §9. `docs/skilltree-reference/skilltree_map_rebuild_spec.md`
  and its 17 screenshots stay in the repo for that epic. The CHART's view
  switcher ships **as a single-item control that says MAP is coming**, or not
  at all — never a dead tab.
- **Extracting a shared `RailShell`.** This is the third consumer of a pattern
  the family-finance epic explicitly chose to copy at two. Three normally
  justifies extraction — but that refactor rewrites two shipped surfaces
  (`/deck`, `/finanzas`) whose behaviour must not change in this epic. Copy a
  third time; open a separate PRP if it ever earns one.
- **Custom jobs / custom departments** (D7).
- **A dashboards view.** The source's third tab. Not asked for; the Command
  Deck already answers most of what it showed.
- **Any change to `/deck`, `/capabilities`, `/board`, `/finanzas` behaviour.**
  This epic *reads* the Deck inventory and *writes* board projects through
  existing contracts. It changes neither.
- **A test framework for the app half.** See "Testing gap".

## Epic-level acceptance (the bar for "done")

- A fresh clone and this family installation are **unchanged**: no new nav
  entry, `/autonomia` redirects, `/api/autonomy/*` returns 404, because the
  module defaults off. Nothing that exists today behaves differently.
- An owner turns the module on in Settings → Módulos, picks `business` mode,
  and the board appears: 7 departments, 165 jobs, correct counts per
  department, correct counts by autonomy and presentation — matching reference
  §3 exactly, verified by the validator and visible on screen.
- The 28 always-on jobs are visibly present and explicitly labelled as having
  no stage. No job is displayed under a stage it does not have.
- A job's drawer shows the ladder with the current rung marked, and the
  sections that should be hidden for its autonomy level are hidden
  (reference §5.1 / chart spec §7's matrix).
- Search dims non-matches without the grid reflowing.
- An owner marks a job `in_development`, writes a note, links it to the real
  `finance-analyst` skill, and sees that skill's actual invocation count on the
  card. A `member` sees all of it and can change none of it.
- Marking a job `live` with no linked artifact asks for confirmation and
  records the self-report; the progress counter distinguishes evidenced from
  self-reported.
- In chat: "¿qué sigue siendo manual en Back Office?" answers from the real
  catalog + overlay, and "marca facturación como live" persists and shows up on
  the board on next load.
- "Build this job" creates a board project named for the job and files the
  agent's work as tasks under it.
- Every string ships in `es` and `en`, the new surface is **not** in the
  i18n-lint allowlist, and the board is keyboard-navigable with visible focus,
  a focus-trapped drawer that closes on Escape, and `prefers-reduced-motion`
  respected.
- No third-party prose ships: every job and skill description is ours (D3).
- `npm run typecheck`, `npm run build`, `npm run i18n:lint`,
  `npm test -w daemon` and the catalog validator all clean.
