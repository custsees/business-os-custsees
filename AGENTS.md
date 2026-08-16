# AGENTS.md — operating manual for the AI working this repo

You (the AI agent reading this) are the **operator** of this app. The human looks
at the screens; you do the work. This file tells you how the repo is wired, how
to set it up for your human from zero, and how to operate every module through
its API instead of the UI.

## What this is

**business-os-new** is a white-label, AI-first business operating system:
Next.js (App Router) + Supabase + Tailwind v4 + optional Tauri desktop. Design
rule of the house: **the UI is a mirror, the agent is the operator.** If your
human asks "what does this button do?", the right answer is "tell me what you
want and I'll do it."

The app does NOT call any LLM itself. The chat proxies to a **daemon** (any HTTP
server implementing the contract in `docs/AGENT-SERVER.md`). You may BE that
daemon, or you may operate the app directly through its API routes — both work.

## Repo map

```
src/app/(main)/        routes (one folder per surface)
src/app/api/           API routes — every agent-facing contract lives here
src/features/<name>/   feature code (components/hooks/lib/types per feature)
src/lib/               supabase clients (server/service/client), auth-utils, permissions
src/shared/            cross-feature components, hooks, stores
supabase/migrations/   the FULL schema, in order (base → canvas → calendar → todoist → finances → local events)
integrations/          scripts that run OUTSIDE the app (todoist sync, calendar pen)
docs/                  deep guides per integration — READ THESE before touching a module
scripts/               desktop build + canvas verification tooling
daemon/                the agent "brain" — Node/TypeScript, Claude Agent SDK (see PRPs/ + daemon/README.md)
PRPs/                  Product Requirement Prompts — the daemon's build blueprints
deploy/                VPS bootstrap script + Caddyfile
```

**The daemon now ships in this repo.** `daemon/` is the "brain" the app proxies
to (`docs/AGENT-SERVER.md`): it implements `/chat/stream`, the cron scheduler,
the Telegram channel, voice I/O, and the agent tools that operate the board /
calendar / finances. Run it locally with `npm run dev -w daemon` or deploy the
whole product with `docker compose up` (see `DEPLOY.md`).

### Divergences from the v1 reference (`custsees/business-os` → `agent-server`)

These are **deliberate**, not gaps — don't "fix" them without a reason:

- **No local SQLite.** v1's daemon owned `db.ts` / `finance-db.ts` /
  `mission-control-db.ts` (better-sqlite3). This daemon is stateless about
  business data: it reads/writes **only through the app's HTTP APIs**, so
  Supabase stays the single source of truth. Local disk holds just SDK
  transcripts, the chatKey→session map, and cron state.
- **No daemon-side memory/brain store.** v1 had `memory.ts` + `brain.ts` (SQLite
  FTS + search) injecting recall into each turn. Here, memory lives app-side
  (`MEMORY_ROOT` + `/segundo-cerebro`), and the Agent SDK owns session
  continuity. If cross-session semantic recall is wanted, add it app-side.
- **No `/commands`, `/usage`, `/ops/stream`, `/ops/recent`.** v1's app called
  those; this app doesn't (its `/ops` and usage read Supabase, and slash commands
  ride the `init` SSE event). Verified against every `CLAUDECLAW_URL` call site.
- **No retail/business-specific modules.** v1's `walmart.ts`, `deal-scoring.ts`,
  `sentinel-engine.ts`, `post-validator.ts` belong to that operation, not to a
  white-label product. Model such things as cron jobs in `daemon/crons.json`.

Surfaces: `/chat` (+ Live voice tab), `/deck` (Command Deck — the fleet's
observatory: sessions/conversations/logs/timeline/map/recall/projects, see
`docs/COMMAND-DECK.md`), `/capabilities` (Integrations/Skills/Agents/MCP/
Automations/Credentials — where you configure the fleet, see
`docs/CAPABILITIES.md`), `/board`, `/calendar`,
`/autonomia` (board/map/coverage/blueprints — a workflow-automation progress
board, business or family mode, see `docs/AUTONOMY-MAP.md`), `/guide` (the
concept hub + guided tours that teach how the whole system connects, see
`docs/GUIDE.md`), `/draw3` (canvas),
`/segundo-cerebro` (Artificial Brain), `/finanzas`, `/settings`.
`/command-center` redirects to `/chat?tab=live`; `/ops`, `/cron` and
`/conversations` are legacy redirects into `/deck` or `/capabilities`
(PRP 25) — nothing links to them anymore, but old bookmarks still land
somewhere real.

## Reusing this repo across installations

This repo is a **template/framework**, not a live installation — it should
never carry a real client's secrets or Supabase project. The agent fleet
lives in that per-installation Supabase project's `agent_fleet_config` table
(not in this repo at all, since PRP 13 — `daemon/agents.json` is a legacy
fallback the daemon only reads when the app is unreachable, see
`daemon/README.md`'s "Agent fleet" section), so it's isolated by installation
the same way the rest of the database is. `crons.json` genuinely is
per-installation disk state and stays git-ignored for that reason. Every
family/company gets its own fresh clone + own Supabase project; see
`docs/MULTI-DEPLOYMENT.md` for the full strategy (config-only vs. per-client
repo, the per-installation checklist, and how to pull framework updates into
an existing installation later) before standing up a new one.

## First-run setup (you can drive all of this)

1. `npm install`, then `cp .env.example .env.local` and fill it — every variable
   is commented inline; the README has a table. Minimum viable: the 3 Supabase
   vars + `OWNER_EMAIL`.
2. Database: `npx supabase link --project-ref <ref>` then `npx supabase db push`
   (applies `supabase/migrations/` in order — profiles, tasks, chat, canvas,
   calendar, todoist link, finances).
3. Start `npm run dev`, have your human sign up at `/signup` with `OWNER_EMAIL`
   (allowlist-gated; the `handle_new_user` trigger creates the profile with the
   owner role).
4. Optional wiring, each with its own guide:
   - Your daemon (chat brain): `docs/AGENT-SERVER.md` — implement `POST /chat/stream`
     (SSE) minimum; share `OPENCLAW_GATEWAY_TOKEN` both directions.
   - Google Calendar: `docs/CALENDAR-AND-CRONS.md` — self-service OAuth
     (Capabilities → Integrations → Google Calendar → Connect, owner/admin,
     see `docs/CAPABILITIES.md`) + the single-pen script
     `integrations/calendar/agent-event.py`.
   - Todoist: `docs/TODOIST.md` — label-gated two-way sync, `integrations/todoist/sync.py`
     on a 5-min launchd/cron.
   - Artificial Brain: `docs/ARTIFICIAL-BRAIN.md` — point `MEMORY_ROOT` at the
     human's curated markdown (`.claude/memory`, `.claude/knowledge`).
   - Finances: `docs/FINANCES.md` — you capture by POSTing and by ingesting
     statement PDFs; the page just mirrors. Which modules this installation runs
     (and the base currency) live in `installation_modules`, edited at
     **Settings → Módulos**; an absent row means enabled with defaults.
   - Local events digest: `docs/LOCAL-EVENTS.md` — configure URLs/interests/location/
     kid ages in Capabilities → Integrations, a daily `events-scout` cron scrapes
     them (WebFetch) and pushes new nearby events to Telegram.
   - Autonomy Map: `docs/AUTONOMY-MAP.md` — a workflow automation progress board, business or family mode (requires enabling the `autonomy` module in Settings, mode picked there too).

## How YOU operate each module (API, not UI)

All server-to-server calls authenticate with `Authorization: Bearer $OPENCLAW_GATEWAY_TOKEN`.

| You want to | Do this |
|---|---|
| Create/update/query tasks | `POST /api/openclaw/action` with `{action: "create_task" \| "update_task" \| "query_tasks" \| "log_activity", ...}` (contract in `docs/AGENT-SERVER.md`). Task actions accept a `project` name to file the task under a board project — `docs/PROJECTS.md` |
| Create a custom skill | Use the `create_skill` tool or `POST /api/openclaw/action` with `{action: "create_skill", id, name, prompt, tools?}` — automatically reloads the in-process daemon registry |
| Create/schedule a cron job | Use the `create_cron` tool (daemon-native `scheduler.create()`) or `POST /api/cron` — supports target `agentId` and `telegram` delivery without daemon restarts |
| Group tasks into a project | `POST /api/openclaw/action` with `{action: "create_project" \| "query_projects" \| "update_project", ...}` — projects are colored buckets on `/board` with an open/closed lifecycle; closing one unassigns its still-open tasks — `docs/PROJECTS.md` |
| View/update autonomy progress | `POST /api/openclaw/action` with `{action: "query_jobs" \| "update_job_status" \| "link_job" \| "query_blueprints", ...}` — read from the catalog, mark a job live with an evidence link (now including `tool`/`api` kinds), or list blueprints and which fleet agents declare them — `docs/AUTONOMY-MAP.md` |
| Put something on the calendar | `python3 integrations/calendar/agent-event.py create --calendar primary --title ... --start ... --end ...` — NEVER write to Google directly; this pen updates Google + the local mirror in one move |
| Record money in/out | `POST /api/finanzas` with `{action: "add_movement", movement: {...}}` (also `add_snapshot` for monthly closes, `add_recurring` for fixed charges) — `docs/FINANCES.md` |
| Turn a statement PDF into ledger rows | Upload to `POST /api/finanzas/documents`, then work it with the `statement-ingestion` skill: claim + fetch, transcribe to markdown, `update_document`, `import_movements` (ALL of a document's rows in ONE call — the dedup ordinal is scoped to the call). Honest counts come back; report them verbatim — `docs/FINANCES.md` |
| Remember something past this conversation | `POST /api/cerebro/memory` with `{name, description, type, content, links?}`. Same `name` overwrites, so re-processing refreshes a node instead of duplicating it. `MEMORY_ROOT` unset → 503: say memory was skipped and carry on — `docs/ARTIFICIAL-BRAIN.md` |
| Check whether a module is even part of this installation | `GET /api/modules`. A disabled module answers **404, not 403**, everywhere — it should look absent, not forbidden |
| — | **Demo mode is browser-only** (`docs/DEMO-MODE.md`) — a Settings switch that fills 8 surfaces with fictional data for review purposes. No API route can ever branch on it (enforced by a CI regression test scanning every route file), so you never see it and never need to account for it: every action/query tool you call always reads and writes the real installation, regardless of what a human's browser is currently showing them |
| Point someone at a guided tour | Link `/guide?tour=<id>` — works from any route. Ids in `docs/GUIDE.md`. Gating (module/role) is enforced client-side and live; an ineligible or unknown link degrades to the plain page, never a broken overlay — `docs/GUIDE.md` |
| Draw/edit on the canvas | `POST /api/draw3/<pageId>/ops` with an ops batch (create/update/delete shapes, connectors) using optimistic concurrency via `agent_version` — `docs/CANVAS.md` |
| Read/store local family events | `POST /api/local-events/agent` with `{action: "query_config" \| "store_events", ...}` — the daily `events-scout` cron/agent uses this; config (URLs, interests, location, kid ages) is set from Capabilities → Integrations — `docs/LOCAL-EVENTS.md` |
| Push a notification to the human's devices | `POST /api/notifications/send` |
| Emit lifecycle/activity events | `POST /api/openclaw/event` |
| Answer in the chat | You ARE the daemon side: implement/serve `POST /chat/stream` (SSE) per `docs/AGENT-SERVER.md` |
| Read/synthesize the human's knowledge | Brain APIs under `/api/cerebro/*` (graph, synthesis) — they read from `MEMORY_ROOT` |
| Search the whole conversation history | You already have this as a tool: `search_history` (granted to every agent by default) — same endpoint the Command Deck's Recall view uses, `POST /api/deck/recall` — `docs/COMMAND-DECK.md` |
| Inspect the fleet's own skills/agents/crons/sessions | `GET /api/deck/overview` (owner/admin session only — not a bearer route, this one's for the human via the browser) — `docs/COMMAND-DECK.md` |
| Check subscription rate-limit cupo / cost-equivalent | `GET /api/deck/usage` (owner/admin session; not a bearer route) — `/deck?view=usage`, `docs/COMMAND-DECK.md`'s "Usage: cupo, not dollars" |
| Use a connected third-party app (Gmail, Notion, ...) | Nothing to call directly — a granted connection's tools appear in your own toolset as `mcp__<app>__<TOOL>` (e.g. `mcp__gmail__GMAIL_SEND_EMAIL`) once `Capabilities → MCP`'s action modal has both configured the connection and granted it to you. A mutating one (send/delete/change data) always asks for confirmation in chat first, and never runs at all from a cron turn — `PRPs/epics/mcp-app-connections/README.md` |

Sync tasks to the human's phone: add the Todoist label (`TODOIST_SYNC_LABEL`,
default `business-os`) — only labeled tasks cross. Completing on either side
closes the other.

## Conventions (follow these when editing code)

- TypeScript strict, no `any` unless the surrounding code already does it.
- Feature-folder architecture: UI in `src/features/<x>/components`, data hooks in
  `hooks`, pure logic in `lib`, types in `types`. Routes in `src/app/(main)` are
  thin wrappers that import from features.
- Data access: browser uses the anon client (RLS-limited); anything owner-scoped
  or privileged goes through an API route using `createServiceClient()`. The
  desktop (Tauri) build has NO browser session — owner data must ALWAYS flow
  through server-side API routes, never `supabase.from()` in the client.
- Roles: `owner` / `admin` / `member`, gated per route in `src/lib/permissions.ts`.
  New surface = add its route there AND to `NAV_LINKS` in
  `src/shared/components/SidebarNav.tsx`.
- Migrations are append-only: new SQL file with a later timestamp, idempotent
  (`IF NOT EXISTS`, guarded policies), never edit an applied one.
- **i18n**: the app ships bilingual (`es` default + `en`) via `next-intl` — see
  `docs/I18N.md`. UI strings go through `useTranslations()`/`getTranslations()`
  and the catalogs in `src/messages/{es,en}.json`, never literal JSX text.
  Run `npm run i18n:lint` before declaring UI work done; code/docs comments may
  still be either language, keep whichever the file already uses. Canvas/Draw3,
  the Command Center voice HUD, Notifications, global Search, and
  Header/RuntimeStatusPill/KeyboardShortcutsHelp are **not migrated yet**
  (allowlisted in the lint script) — don't assume they're covered.
- Verify with `npm run typecheck` and `npm run build` before declaring done.
- Desktop caveat: web deploy and desktop app are SEPARATE builds. After changing
  code, the installed `.app` stays old until `npm run desktop:install`.
- **Model ids**: never hand-write a Claude model id outside
  `daemon/src/agent/models.ts` (`CURATED_MODELS` + `DEFAULT_MODEL`). Everything
  else — the app's model picker, agent forms, the daemon's inline `/model`
  command — reads from there (merged with a live Anthropic lookup, PRP 26).
  `.example` config files and the Deck mock fleet are the only exceptions, and
  they're commented as mirrors, not sources of truth.

## Known alpha gaps (be honest about these)

- `supabase db push` against a virgin project is not yet verified end-to-end.
- Tauri desktop packaging (`cargo build`) untested on a clean machine.
- Brain rooms Plasticidad/Metabolismo are documented (schema + write contract in
  `docs/ARTIFICIAL-BRAIN.md`); the daemon can host their nightly crons (add jobs
  to `daemon/crons.json`), but the "organ" prompts that populate
  `plasticidad_*` / `metabolismo_*` still need writing.
- **Family-finance epic** (`PRPs/completed/epics/family-finance/`) is done: statement
  PDFs (bank/card/investment/mortgage/car loan) become deduped ledger movements
  and brain memories, the surface is gated per installation by
  `installation_modules` (off / `family` / `business`) with a **configurable base
  currency**, `/finanzas` is rail-navigated, and a comparison/forecast layer
  landed. Four things a live session could NOT verify, all needing the owner:
  the **calendar-sync cron ships unregistered** (its acceptance is "run twice,
  zero duplicate events", and testing that writes into the family's real Google
  Calendar); the **fidelity of a real multi-page statement** read against its
  PDF; a genuine **`member` session** (the policy functions are unit-verified but
  no second user exists); and the **Telegram finance digest** as an actual
  message from a real month of data.
- i18n's UI sweep (PRP-02) covers 8 surfaces (Chat, Board/Tasks, Calendar,
  Finances, Brain, Ops/Cron, Settings, Auth) — see `docs/I18N.md` for exactly
  what's left (Canvas/Draw3, Command Center voice HUD, Notifications, Search,
  some shared chrome). PRP-03 (daemon-side locale, per-recipient push
  localization, currency/date formatting) is done — see `docs/I18N.md`'s
  "Locale beyond the UI" section.
- **Daemon** (`daemon/`) is verified end-to-end for web chat (streaming, resume,
  ack/complete, interrupt), agent tools, cron, and `/synthesize`. Two paths need
  live verification with real credentials: the AskUserQuestion QuestionCard
  round-trip (needs the chat UI) and the Telegram channel + voice (needs a bot
  token + Groq/ElevenLabs keys). Docker images build per `DEPLOY.md` but the full
  `docker compose up` has not been run on a clean VPS yet.
- **Multi-agent epic** (`PRPs/completed/epics/multi-agent/`) is done: a declarative agent
  fleet with per-agent persona/model/effort/tool-scoping/skills/delegation
  (Supabase-backed `agent_fleet_config` since the completed `13-agent-fleet-
  supabase-config` PRP — `daemon/agents.json` is a legacy fallback only, read
  when the app is unreachable; see `daemon/README.md`'s "Agent fleet"
  section), and the app opens `/chat` to
  `member`/`admin` with server-enforced per-role agent access
  (`src/lib/agent-access.ts`) and per-user conversation isolation. Verified via
  typecheck/build/tests and standalone scripts exercising the actual guard
  logic (no `ANTHROPIC_API_KEY` in the dev environment to run a real model
  turn, and no live Supabase project to exercise the new RLS policies against
  real rows) — a real multi-user smoke test is the next thing to run before
  trusting this in production.
- **Command Deck epic** (`PRPs/completed/epics/command-deck/`) is done — `/deck`:
  Home dashboard, Skills/Agents/Crons library, fleet+projects Map, Sessions
  (with transcript viewer + resume), Projects, Timeline heatmap, Recall
  (keyword search + an Ask mode that reuses the daemon's existing ephemeral
  `/synthesize` turn). Full write-up, including every deliberate scope
  correction made while implementing (e.g. why Recall doesn't deep-link into
  Sessions), lives in `docs/COMMAND-DECK.md` and each PRP's status block.
  Two things a live session couldn't verify: the Windows Task Scheduler
  keep-alive scripts (`scripts/keepalive/`) reach the actual registration
  call cleanly but fail on "Access is denied" from this sandboxed shell —
  register them from the owner's own terminal and confirm with a real
  reboot; and the full click-through QA pass (both themes, both locales,
  mobile width) is scripted but needs a human with a browser to actually
  watch it render.
- **Autonomy Map epic** (`PRPs/completed/epics/autonomy-map/`) is done — `/autonomia`:
  A live status board of process migration from manual to autonomous, backed by a 
  curated JSON catalog. Four things a live session couldn't verify: the full browser 
  click-through (search dimming, drawer focus trap, keyboard nav, responsive rendering) 
  due to DPAPI limitations; a genuine second `member`-role user exercising the read-only 
  board live; the Tauri desktop build for this specific surface; and a real agent chat 
  turn exercising the three new MCP daemon tools for linking and querying jobs.
- **Autonomy MAP + Skills catalog** (`PRPs/completed/epics/autonomy-radial-map/`,
  `PRPs/completed/epics/autonomy-skills-catalog/`) are done — `/autonomia?view=map` (a
  two-state zoomable polar wheel over the same catalog, see `docs/AUTONOMY-MAP.md`) and
  `/autonomia?view=blueprints` (the 78-blueprint catalog — "skills" until
  `agent-blueprint-taxonomy` PRP 02 renamed it — cross-referenced against fleet
  coverage). Both were implemented outside this repo's usual PRP loop; a follow-up
  `autonomy-map-hardening` epic (`PRPs/completed/epics/autonomy-map-hardening/`) found
  and fixed the resulting defects — a design-token family that resolved to nothing at
  runtime, an i18n allowlist exemption instead of a translation, the wheel's rotation
  never reaching the department hubs, the fan's span and its fit-to-container scale, a
  hydration mismatch, an idle physics loop that never parked, a fleet-inventory fetch
  that wasn't role-gated, and a map→catalog skill link that discarded its own id — see
  that epic's README for the full list (F1–F12) and each PRP's status block for what
  was a bug vs. a deliberate, now-documented deviation from spec. What a live session
  still couldn't verify: the full click-through this epic's own README flags as never
  having happened (wheel drag, dive/rise, both themes, both locales, mobile width, a
  genuine `member` session on either view) — everything here was verified by reading
  code, the compiled CSS/JS, and `git log`, not by opening a browser.
- **Autonomy family mode epic** (`PRPs/completed/epics/autonomy-family-mode/`) is
  done: `/autonomia` renders two fully independent, structurally complete catalogs
  — business (7 departments, 165 jobs, 78 skills, unchanged) and family (7
  departments, 84 jobs, 41 skills, ~1,500 bilingual prose fields, `npm run
  validate:autonomy` reports 100% authored in both locales with the coverage gate
  now wired into CI). The mode also reaches board state (`autonomy_job_state`/
  `_events` gain a `catalog` column, each mode's progress independently scoped and
  surviving a flip) and the daemon's fleet (`agent_fleet_config.mode` and each
  cron's `mode` field, both nullable — the 3 agents and 5 crons running today are
  carried into every mode via the "absent means every mode" rule, so flipping to
  family does not deactivate a working installation). Found and fixed two real
  defects along the way, beyond the epic's own scope: a `useAutonomyState` data-fetch
  effect that would have gone stale on an in-place mode change (missing `catalog` in
  its dependency array — the same class of bug the epic's own PRP flagged and asked
  to be checked for), and a `POST /agents/reload` handler that refreshed the agent
  registry but never told the cron scheduler to re-evaluate its already-loaded jobs
  against the new mode. This AGENTS.md correction (the fleet has been Supabase-backed
  since PRP 13, not `daemon/agents.json`) was itself a side finding from this epic's
  discovery phase. What a live session could not verify: the full browser
  click-through in either mode (both themes, both locales, mobile width — no browser
  available in this environment, the same gap every prior autonomy-map epic hit); a
  genuine second `member`-role session against the family board; the Tauri desktop
  build for these surfaces; a live Supabase round-trip of the new `catalog` column and
  the fleet mode filter (no Supabase project connected in this environment either);
  and `docker compose up` on a clean VPS exercising PRP 06's daemon boot changes
  (pre-existing gap, unchanged by this epic — if that verification happens, do it
  after this epic lands). Family coverage today shows `local-events-finder` as
  `planned` via the existing fuzzy-match mechanism with zero new fleet code, proving
  the carry-over payoff is real; `statement-reader`/`budget-analyst` don't clear the
  match-strength bar against their real counterparts and read `unfulfilled` — closing
  that gap is a live-fleet edit (adding the id to an agent's `skills[]`), not a code
  change, per the epic's own instruction not to weaken the matching rules.
- **Agent taxonomy epic (`PRPs/completed/epics/agent-blueprint-taxonomy/`) is
  done** (`docs/AGENT-TAXONOMY.md`): the autonomy catalog's `skills[]`
  (really job titles like "Billing Manager") is now **`blueprints[]`**
  everywhere — both catalogs, all four copy files, the app's types/
  components/i18n, and the coverage library (renamed
  `suggest-blueprint-coverage.ts`, and honesty-fixed: a fleet-inventory name
  match used to count as "deployed" on its own; now every inventory match
  caps at "planned", and the only two paths left to "deployed" are real
  job-board evidence and an explicit `agent_fleet_config.blueprint_ids`
  declaration). The 7 jobs that used to carry two skills each now have
  exactly one owning blueprint, per `docs/AGENT-TAXONOMY.md` §10's decision
  to reject an array fallback. PRP 03 shipped the explicit link itself:
  `blueprint_ids text[]` (nullable, no backfill — same carry-over idiom as
  `agent_fleet_config.mode`) plus a Settings → Agents checkbox picker
  sourced from both catalogs (server-computed, not client-bundled — the
  catalog JSON is ~600KB and has no reason to ship to `/settings`). Found and
  fixed the identical `mode`-omitted-from-the-`.select()`-list bug
  `blueprint_ids` was about to reintroduce (`daemon/README.md` now says so).
  PRP 04 widened `autonomy_job_state.linked_kind` to `tool`/`api` and added a
  daemon `query_blueprints` tool — the two new evidence kinds turned out to
  need a genuinely new manual-entry section in `LinkPicker.tsx` rather than
  two more enum values slotted into the existing picker, since neither an
  MCP tool nor an API route has a fleet inventory to browse the way a
  skill/agent/cron does. Also caught two smaller pre-existing issues while
  widening the type: `AutonomyLinkedKind` is declared twice
  (`types/index.ts` and `useAutonomyState.ts`, left as-is, not this epic's
  scope to consolidate) and `BoardView.tsx` had its own hand-written,
  narrower copy of the same type that `tsc` caught the moment the real one
  widened. What a live session could not verify: the two migrations'
  constraint/column changes against a real Supabase project (none reachable
  from this environment — the standing gap every migration-bearing PRP here
  has flagged), a live agent chat turn actually calling `query_blueprints`/
  `link_job` with the new kinds, and the usual browser click-through (both
  themes, both locales, mobile width) every autonomy epic has flagged since
  the first one. Decided 2026-08-05, shipped the same day (PR #46, #47);
  scaffolded alongside two follow-on epics under `PRPs/epics/`:
  `agent-blueprint-hiring-flow/` (the "hire this blueprint" payoff — shipped
  the same week, see its own bullet below) and `board-teammates-rename/`
  (the third "agent" collision — `public.agents`, the Kanban board's
  AI-teammate roster, renamed to `board_teammates` — pure hygiene, no
  urgency, 2 PRPs — also shipped the same week, see its own bullet below). A
  follow-up analysis pass on that third epic (2026-08-05, same day) found and
  scoped in two more items: a fourth "agent" collision (a hand-maintained
  `export interface Agent` in `src/types/database.ts`, renamed to
  `BoardTeammate`) and the table's own `role text default 'agent'` column,
  confirmed live in `TaskDetailPanel.tsx`'s `@mention` picker and renamed to
  `title` rather than dropped. That same pass declined a full rename of the
  7 dependent tables' FK columns (`agent_id` etc.) and adopting Supabase's
  type codegen — both worth doing eventually, neither bundled in. It also
  surfaced a genuinely open, unscoped question: no code path anywhere in the
  app creates a `public.agents` row (only lookups by session_key/name/uuid),
  and no seed data ships, so whether this table has real rows in any actual
  installation is unknown — that answer decides a bigger follow-up (finish
  the missing "create a teammate" UI, or reconsider the feature) that isn't
  scoped into any epic yet. Noted here so none of it gets forgotten.
- **Agent Blueprint Hiring Flow epic
  (`PRPs/completed/epics/agent-blueprint-hiring-flow/`) is done**: the
  taxonomy epic's own deferred payoff, decision-log item 4 — clicking "Hire"
  on an open Agent Blueprint's drawer now scaffolds a real, working draft
  agent instead of requiring a manual Settings edit. `POST
  /api/settings/agents/hire` (owner/admin only) generates an id from the
  blueprint's own id, seeds persona from its description, declares
  `blueprint_ids: [thatId]`, and leaves the row `is_active: false`; a new
  `AgentReviewScreen` (full-page, not a modal — decision 3) shows blueprint
  context (department, owned jobs) alongside the standard editable fields
  and an Activate action; the "Hire" button itself lives on
  `BlueprintDrawer.tsx`, hidden entirely for member sessions and once a
  blueprint already reads `'deployed'`. Two real gaps found and fixed along
  the way, neither anticipated by the epic's own written plan: `PATCH
  /api/settings/agents/:id` had **no field that could ever set `is_active:
  true`** (a hire could be created but never activated without this), and
  the specified "safe to hard-delete a discarded draft" predicate
  (`is_active=false && is_default=false && blueprint_ids non-empty`) turns
  out **not** to be unique to a never-activated draft — a real agent
  soft-deleted through the ordinary `DELETE` route while it still carried
  `blueprint_ids` lands in the identical shape, so the hard-delete path adds
  a `chat_sessions` emptiness check on top rather than trusting the
  predicate alone. Also the **third** time this epic family has caught the
  same doc/code mismatch first flagged by the taxonomy epic's PRP 03:
  `CoverageView.tsx` (named by this epic's own goal statement, PRP 04's
  title, and `docs/AGENT-TAXONOMY.md` itself) has zero blueprint-coverage
  code — the real reframe target, confirmed by a repo-wide grep before
  writing any code, is `BlueprintCoverageBadge.tsx`/`BlueprintsView.tsx`.
  The coverage badges there now read filled/in-progress/open instead of
  deployed/planned/unfulfilled (the internal `CoverageStatus` data values
  are unchanged — only the displayed vocabulary was reframed), plus a new
  per-department "hiring report" summary matching
  `docs/AGENT-TAXONOMY.md` §4's own worked example. This epic is also this
  repo's occasion for its **first automated test runner** (`vitest`, Node
  environment, wired into CI right after Typecheck) — deliberately scoped to
  pure-logic unit tests rather than a full component/browser harness, and
  including one suite (`computeHiringReport`) exercised against the real
  business catalog data rather than synthetic fixtures. Decided/shipped
  2026-08-05, 4 PRPs across PRs #49-#52, each independently merged to `main`
  (unlike the taxonomy epic's PRP 01+02, nothing here needed bundling to
  keep the build green). What a live session could not verify: the same
  standing gap every epic in this family has flagged — a live Supabase
  round-trip (no project reachable from this environment) and the full
  browser click-through (hire → review → activate/discard, both themes,
  both locales, a genuine member session seeing no "Hire" button).
- **Board Teammates Rename epic
  (`PRPs/completed/epics/board-teammates-rename/`) is done**: resolves the
  third "agent" collision `docs/AGENT-TAXONOMY.md` §8 flagged and
  deliberately deferred — `public.agents` (the Kanban board's AI-teammate
  roster, assignable to tasks, unrelated to both `agent_fleet_config` and
  the autonomy catalog's Agent Blueprints) is now `public.board_teammates`,
  metadata-only (`alter table ... rename`), so every one of the 7 tables
  with a foreign key into it (`task_assignees`, `saved_views`, `documents`,
  `messages`, `activities`, `notifications`, `conversations`) kept resolving
  with zero changes on their side — Postgres tracks FKs by OID, not name.
  Those FK columns (`agent_id` etc.) are deliberately left unrenamed, a
  scope call this epic's own research made explicit rather than leaving
  implicit: renaming them would have multiplied a "pure hygiene, no rush"
  item's size for no functional gain. Also renamed the table's own `role`
  column to `title` (confirmed live in `TaskDetailPanel.tsx`'s `@mention`
  picker, kept rather than dropped) and the fourth "agent" collision — a
  hand-maintained `export interface Agent` in `src/types/database.ts` — to
  `BoardTeammate`. The app-side PRP's own written 8-file list undercounted
  its blast radius by one, the same class of gap every epic in this family
  has hit: `SearchDialog.tsx` needed updating too, both as necessary
  follow-through for a `useSearch.ts` type rename and because it was a
  real, user-visible instance of the exact ambiguity this epic exists to
  resolve — global search's result-group label read "Agents" for Kanban
  teammates, one click away from `agent_fleet_config`'s entirely different
  agents elsewhere in the same app. Also confirmed, not just assumed: the
  base schema's one generic RLS policy on this table (`<table>_
  authenticated_all`) is the only policy that ever existed on it (grepped
  every migration), so its rename was safe to write unconditionally.
  Pure hygiene, no urgency — picked up immediately after
  `agent-blueprint-hiring-flow` shipped, matching this file's own updated
  note above. Decided/shipped 2026-08-05, 2 PRPs, PRs #54-#55. Still
  genuinely unresolved, exactly as before this epic started: **whether
  `public.agents`/`board_teammates` is populated in any real installation**
  — no code path anywhere creates a row (only lookups by
  session_key/name/uuid) and no seed data ships. That answer decides a
  bigger follow-up (finish the missing "create a teammate" UI, or
  reconsider the feature) not scoped into any epic yet. What a live session
  could not verify: the migration against a real Supabase project (the same
  standing gap every migration-bearing PRP here has flagged) and the usual
  browser click-through (`@mention` picker, task assignment, global
  search).
- **Software Development department epic
  (`PRPs/completed/epics/software-dev-department/`) is done**: adds
  **Software Development** as the business autonomy catalog's 8th
  department (`software-dev`, indigo `#6366F1`) — 24 staged jobs across all
  4 waves, 4 always-on human-edge jobs, 12 blueprints, 100% bilingual
  coverage. Needed two revision passes before any of its 4 written PRPs
  could run as-is, both fully documented in the epic's own README. The
  first (pre-flight audit, before implementation started): the dynamic
  N-department radial engine PRP 01 proposed rebuilding had already shipped
  in `autonomy-family-mode` (nothing to implement there — adding the
  department to `catalog.json` was the entire remaining work); PRP 02's 4
  "always-on" jobs (vulnerability scanning, dependency updates, error
  monitoring, health digests) inverted what `always_on` actually means in
  this catalog — "stays human forever," not "runs continuously" — and would
  have failed 2 of the validator's 3 always-on rules; the CI-enforced
  validator (`AUTONOMY_REQUIRE_FULL_COVERAGE=1`) was never mentioned in any
  of the 4 PRPs despite freezing every count they'd need to raise; and PRP
  03 targeted `daemon/agents.json`, the legacy fallback, instead of
  `agent_fleet_config`. The second, deeper pass (once implementation
  started): this daemon registers **exactly one MCP server**
  (`business-os`, its own app tools — `daemon/src/agent/engine.ts`) and has
  no GitHub/Cloud Run/Firebase integration to bind coding-capable agents
  to — not a missing config value, a whole unbuilt subsystem. Put to the
  owner directly rather than assumed: **catalog-only department**, chosen
  over building that MCP infrastructure first (a separate, much larger,
  unplanned epic) or shipping the catalog with no agents at all. The 3
  seeded personas (`dev-lead`, `code-agent`, `qa-agent`) run on the real
  existing tool allowlist — task/project tracking, the autonomy actions,
  memory, search, delegation, plus `Read`/`WebSearch`/`WebFetch` where the
  persona genuinely benefits — the same way every other agent in this fleet
  already operates, not through a code-execution tool that doesn't exist.
  `blueprint_ids` partitions all 12 of the department's blueprints across
  the 3 agents with zero overlap, so every one reads **filled** in the
  hiring report (`agent-blueprint-hiring-flow` epic's payoff) from the
  moment the seed migration lands, not a fuzzy fleet-inventory guess. The
  would-be PRP 04 ("cross-app integration") retired into a verification
  note inside PRP 03 rather than shipping as its own PR: `BuildJobButton.
  tsx` already files "build this job" work under a real board project
  generically for any department with zero per-department code, and Command
  Deck's fleet view / `/chat`'s agent picker both list whatever
  `agent_fleet_config` rows exist the same generic way — PRP 03 seeding 3
  rows was the entire "integration" PRP 04 asked for. Its Brain/Finance/
  slash-command sections were declined outright as unplanned, unrelated
  feature work naming APIs and fields that don't exist (`create_task` has
  no `department` param, brain `MEMORY_TYPES` is a fixed code enum, no
  slash-command router exists in `CommandPalette.tsx`). Also this repo's
  **second data-layer test suite**
  (`src/features/autonomy/data/index.test.ts`, generic across both
  catalogs rather than hardcoded to one department's counts — it caught a
  false assumption in its own first draft, that a staged job's blueprint
  must belong to the job's own department, which turned out to be
  legitimately false for a pre-existing cross-department blueprint) and a
  fleet-seed validation test
  (`software-dev-agent-seed.test.ts`) that exists specifically because a
  migration's `blueprint_ids` bypass the app's own `unknownBlueprints()` API
  validation entirely — nothing else would have caught a typo'd id there.
  Content for 24 jobs × 2 locales was authored via a throwaway generation
  script rather than ~300 individual edits, verified against
  `validate-autonomy-catalog.mjs` and discarded, not committed. Decided/
  shipped 2026-08-06, 3 PRPs (revised from 4) across PRs #56-#57, each
  independently merged to `main` (PRP 01+02 bundled — same red-build
  reasoning the taxonomy epic's PRP 01+02 established as precedent — PRP 03
  separate). What a live session could not verify: the migration against a
  real Supabase project (the standing gap every migration-bearing PRP here
  has flagged) and the usual browser click-through (the 8-spoke radial map,
  DepartmentTabs, a live agent chat turn actually exercising one of the 3
  new personas).
- **Dapta MCP Integration epic** (`PRPs/completed/epics/dapta-mcp-integration/`)
  is done: generalized the Composio-only connection core into a
  provider-neutral one (`mcp_connections`, a six-state tool-risk vocabulary,
  a generic `activate_mcp_connection` RPC) and added Dapta as the first
  direct-key remote-MCP provider — a real, live-discovered 77-tool server
  classified into 14 curated capability packs, a daemon `canUseTool` gate
  that's now the real authorization boundary for every remote tool call
  (not only mutating ones), a metadata-only run log/rate limiter/health
  check/tool-drift detector, and — this epic's final PRP — Dapta surfaced as
  reusable Agent Blueprint equipment: a code-owned mapping from 12 real
  business Blueprints to the packs they need, a five-state honesty model
  (Not connected / Connected-needs-configure / Configured-not-granted /
  Equipped / Needs-policy-review) on the Blueprint drawer and the hire/
  review screen's explicit "Equip this agent" action, remote MCP tools as
  first-class `LinkPicker` evidence (reusing the existing `'tool'`
  `linkedKind`, no new one, no migration), and a Capabilities deep-link
  contract (`provider=`, `configure=`, repeated `pack=`, `agent=`,
  `return=blueprint:<id>`) tying it all together. Found and fixed one real
  latent bug along the way: `CoverageView.tsx`'s drift check for
  `linkedKind === 'tool'` only ever understood Connected Action ids, so an
  MCP-qualified ref would have silently read as "not drifted" no matter
  what — impossible to hit before this epic added MCP-tool evidence to link
  in the first place, fixed as part of wiring the new evidence kind in.
  Also discovered that `LinkPicker` was already owner/admin-only in
  practice (`JobDrawer.tsx` only ever renders it behind `canEdit`, even
  though `/autonomia` itself is member-visible), which narrowed the final
  PRP's own "member role-filtering" requirement down to the one surface
  that genuinely needed it — the Blueprint drawer's Equipment section — via
  a new `GET /api/autonomy/mcp-equipment` route rather than loosening
  `/api/deck/overview`'s owner/admin gate. The add-one equip grant RPC
  (`equip_agent_mcp_connection`) bumps the connection's `definition_version`
  even though it never touches `allowed_tools`/`tool_policy_map`, deliberately
  making that version check a real optimistic lock across BOTH the equip
  path and the configuration modal's own full-replace save, not just within
  each one separately. Six PRPs, decided/shipped 2026-08-13 through
  2026-08-15. What a live session could not verify, on top of the standing
  gaps every migration-bearing PRP in this repo has flagged (a live
  Supabase round-trip, RLS against real rows): no Dapta workspace API key
  was ever available in this environment, so the operations PRP's own
  thirteen-step live acceptance run against a real Dapta workspace remains
  genuinely blocked on an owner supplying one — not weakened or waived
  around; and the usual full browser click-through (both roles, both
  locales/themes, mobile width, keyboard/focus, a live agent chat turn
  actually calling a granted Dapta tool) never ran, the same standing gap
  every epic in this family has recorded since the first one.
- **Per-agent MCP equipment epic
  (`PRPs/completed/epics/agent-mcp-equipment/`) is done** — 6 PRPs, each
  independently merged to `main`, cut after #98/#99/#100 merged
  2026-08-14. Closed a
  real expressiveness gap, not a UI one: `mcp_connections.allowed_tools` was
  a single workspace-wide list and `agent_fleet_config.mcp_connection_ids`
  an all-or-nothing slug grant, so two agents could never hold one
  connection with different powers — `daemon/src/agent/remote-mcp.ts` used
  to flat-map the whole `allowedTools` for every granted agent, and
  `NewAgentForm.tsx` had zero MCP references at all. Added
  `agent_fleet_config.mcp_tool_grants jsonb` (nullable, no backfill,
  absent-key-means-every-tool — same carry-over idiom as `mode` and
  `blueprint_ids`), a provider-neutral tool-level equipment picker
  (`AgentEquipmentPicker.tsx`) shared by the create and hire flows, and
  daemon-side narrowing at every mount/allow site via a deliberately
  duplicated (not shared-package) `effective-tools.ts`, mirroring
  `connection-grants.ts`'s own established precedent. The two most
  load-bearing of its eight owner decisions: **the workspace list is always
  the ceiling and the intersection is silent** (narrowing a connection
  workspace-wide instantly reduces every dependent agent, no override, no
  review gate), and **the default agent gets delegation awareness, not
  tools** — told which teammate holds which connection so it can hand off,
  never auto-granted anything itself. That second decision needed a real
  design change mid-implementation: the daemon turned out to have **no
  concept of the current chat requester's role anywhere** in its
  turn-handling path (role gating is entirely app-side), so instead of
  threading a new field through the whole chat API contract, a teammate is
  only mentioned if its own `visibleToRoles` is a superset of the default
  agent's — a static property with the identical safety guarantee and zero
  new API surface. The same "column added but omitted from a downstream
  select/map list" bug this file already knew from `mode` and
  `blueprint_ids` recurred **three separate times** across this one epic
  (`agent-fleet-seed.ts`'s select, the `agents-config` route's response
  map, `deck-projection.ts`'s own select) — worth remembering as a class of
  bug this codebase keeps re-discovering, not three unrelated incidents.
  `DeckInventory.mcpConnections` had existed since `dapta-mcp-integration`
  PRP 06 but `buildAgentsGraph()` rendered only
  `agent`/`skill`/`action`/`hub` — the Deck map had never drawn a single
  MCP connection until this epic's PRP 05, whose edges are labelled with
  the real per-agent *effective* tool count, not the workspace count (a
  new `effectiveToolCountByAgentId` field the Deck's own MCP projection
  had no equivalent of before). Deliberately declined: **no operator-table
  row for the grant contract**, since this file's own Connected Actions
  rule says agents may use an already-granted connection but never create,
  configure, or grant one, least of all to themselves.
- **Mission Control skins epic** (`PRPs/completed/epics/mission-control-skins/`)
  is done — three complete, switchable visual designs for `/mission-control`,
  the way palettes already work for the rest of the app: **Paper** (the
  moodboard read literally — acrylic slabs with a visible colored edge on
  warm cream paper, color encodes source identity only, never status),
  **Widgets** (Apple Health/Widgets content — activity rings, app-icon
  badges — rendered with a futuristic glass-and-glow form, the owner's own
  synthesis of two earlier concepts), and **HUD** (the pure command-centre
  read, built from the app's own palette-owned tokens — the one skin the
  active app-wide palette visibly influences). 4 PRPs, each independently
  merged (PRs #120–#123). The load-bearing architectural call: a skin
  chooses which React component tree renders, which a client-only store
  (the mechanism theme/palette already use) can't do without a hydration
  mismatch — so the skin persists in a **cookie**, resolved server-side in
  `page.tsx`, a deliberate divergence from how theme and palette persist.
  Only `skins/` triples per skin; `data/`, `types/`, `stores/`, `lib/`, and
  `hooks/` stayed singular and shared throughout, proven by the three
  pre-existing core test suites passing **unchanged** across all four PRPs.
  The epic's one new data derivation, `lib/momentum.ts` (Widgets' three
  "today's momentum" rings), resolved a real modeling gap explicitly rather
  than faking it: `MissionTask` carries no history, so ring 1 reads "started
  urgent" from the immutable fixture seed and "is it done now" from the live
  list, matched by id, documented inline as a deliberate trade-off. PRP 04's
  accessibility pass found more than its own written scope anticipated:
  computing WCAG contrast by hand for every accent-colored *text* usage
  (as opposed to border/dot/background usages, held to a looser threshold)
  turned up real, quantified failures across all three skins — Paper's
  chartreuse/butter/coral, Widgets' Apple-system blue/orange, and HUD's own
  `--warning` amber all measured well under the 4.5:1 minimum as small
  text. Fixed with one consistent rule (accent color moves to neutral ink
  for text, stays on the border/dot/edge that already carried the signal;
  a few genuine severity spots got a properly-darkened, WCAG-checked "ink"
  token instead of touching the app's shared `--warning`/`--error`
  tokens) — except one edge case left as a documented finding, not a fix:
  HUD's eyebrow text deliberately reads the app's own `--primary` token,
  and the `chartreuse` palette's primary measures under 4.5:1 there, which
  is an app-wide palette characteristic outside this epic's remit to
  rework. What a live session could not verify: the standing gap every UI
  epic here has recorded — the full browser click-through (three skins ×
  two themes × two locales × desktop and 390px, twelve renderings nobody
  looked at); the contrast fixes above came from computing luminance
  ratios against literal CSS color values, not from rendered pixels.
- **Demo Mode epic** (`PRPs/completed/epics/demo-mode/`, `docs/DEMO-MODE.md`)
  is done — one Settings switch filling all 8 data-bearing surfaces
  (Mission Control, Deck, Board, Calendar, Finanzas, Cerebro, Autonomía,
  Chat) with fictional, deterministic, bilingual data, replacing two
  unrelated mechanisms that predated it: Mission Control's always-on
  fixtures (had no off switch at all) and the Deck's own Spanish-only,
  in-memory `?mock=1` toggle. The scoping pass itself was the deliverable
  for the brief's own "revisa todos los lugares" ask: only two surfaces had
  demo data going in, `/activity`/`/ops`/`/conversations` turned out to be
  pure redirects into `/deck` (so their demo is the Deck's for free — 8
  real surfaces, not the 11 the nav implies), and Board's `useTasks` write
  path turned out to be scattered `supabase.from('tasks')` calls across
  four components with no API route in between — the finding that forced
  the epic's central rule: **demo data is constructed in the browser,
  never on the server**, enforced by `src/lib/demo-mode-seal.test.ts`
  scanning every route under `src/app/api/` for a demo-mode import, not
  merely documented as a convention. Chose one of two architectures per
  surface rather than a single template: a fully separate tree with its
  own persisted store (Board/Calendar/Finanzas/Chat) wherever the real
  write path was scattered and unsafe to reuse, or the real components
  plus a `demo` prop/internal branch (Mission Control/Cerebro/Autonomía)
  wherever the real data shape was simple, client-owned, and safe to
  share — Finanzas' `FinanceSummary` specifically was NOT reused even
  though it's the same "just data" shape Autonomía's overlay is, because
  it's computed server-side across 1600+ lines and hand-fabricating that
  precision for a demo would have been the exact "invented number that
  looks real" failure mode this epic's own hazard about Finanzas warns
  against — so Finanzas got a narrower, read-only, honestly-simpler
  summary instead. Every write-capable demo surface's `seal.test.ts` was
  verified to actually catch a deliberately injected leak (Supabase
  import, real hook import, real API fetch) before being trusted, not
  just written and assumed correct — and that verification pass itself
  caught a real, exploitable gap in the first two such tests (Board's and
  Calendar's, both already merged): every forbidden-import pattern
  required the FULL absolute path, which a relative import
  (`../hooks/useTasks` instead of `features/tasks/hooks/useTasks`) would
  have silently slipped past. Fixed retroactively in all three (plus the
  new one written alongside the fix) by anchoring patterns on a
  quote/backtick boundary instead of requiring the `@/` alias. Mission
  Control's fixtures going from always-on to off-by-default is a real,
  deliberate, user-visible regression — the epic's own README calls it
  out by name rather than letting it read as an oversight, and the page's
  first load now shows only real in-progress board tasks (often itself
  empty) with a signpost toward `Settings → Demo mode`. What a live
  session could not verify: the standing gap every UI epic in this repo
  has recorded — the full click-through across 8 surfaces × demo on/off ×
  two themes × two locales × mobile width, plus a live Supabase
  round-trip confirming no demo row was ever actually written (no
  Supabase project reachable from this environment) and a real agent chat
  turn confirming it reads real data while a browser alongside it shows
  demo (no live daemon in this environment either).

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Connected Actions operator rule

Connections are configured and reviewed only at **Capabilities → Integrations
→ Connected Actions**. Treat a provider URL as write-only protected input:
never ask for it in chat, put it in a Skill/Agent prompt, log it, or return it
from an API. Agents may invoke an already active Action within its current
grant; they may not create, connect, test, or activate one for the human.

The same rule extends to **MCP App Connections** (`Capabilities → MCP`,
`mcp-app-connections` epic decision 9, generalized across providers by
`dapta-mcp-integration` epic PRP 01, `PRPs/completed/epics/dapta-mcp-integration/`):
connecting a third-party app —
whether via Composio's hosted OAuth or a direct provider like Dapta's pasted
workspace key — choosing which of its actions/tools are enabled, and
granting it to specific agents are all owner/admin browser actions. Agents
may use an already-granted connection's tools within their current grant;
they may not create, authorize, configure, rotate, or grant one to
themselves or another agent, regardless of provider or connect strategy. The
generated MCP session/endpoint URL and headers (any provider) are exactly as
protected as a Connected Action's provider URL — never ask for them, log
them, or return them from an API; the daemon only ever receives them
decrypted over the bearer channel it already trusts (`GET /api/openclaw/
mcp-connections`), in memory, never on disk.
