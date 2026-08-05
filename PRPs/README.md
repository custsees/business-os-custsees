# PRPs — Product Requirement Prompts for the Agent Daemon

This folder holds the implementation blueprints for building the **agent daemon** — the
"brain" that Business OS expects at `CLAUDECLAW_URL` (default `http://localhost:3099`)
but does not ship. Each PRP is a self-contained work package: goal, verified contract
facts, files to create, design decisions, acceptance criteria, and verification steps.
They are written to be handed to an AI agent (or a human) and executed top to bottom.

## Why

The repo contains only the app half of the product: a Next.js dashboard that mirrors
state and proxies every intelligent action to an external daemon over HTTP
(`docs/AGENT-SERVER.md`). Without the daemon, a fresh clone yields a beautiful UI where
nothing responds. These PRPs build the daemon **inside this repo** (`daemon/` npm
workspace) so the product becomes self-contained and plug-and-play deployable — first
locally, then on a client-owned VPS via docker-compose.

## Fixed decisions (agreed before writing these PRPs)

| Decision | Choice |
|---|---|
| Engine | Claude Agent SDK (`@anthropic-ai/claude-agent-sdk`), Node/TypeScript |
| Layout | Monorepo: `daemon/` folder, npm workspace |
| Channels v1 | Web chat (existing UI), Telegram (text + voice notes + media), Cron |
| Voice | Groq Whisper STT in, ElevenLabs TTS out |
| Security | `security-preamble.ts` (external data = display-only boundary) + `security.ts` (non-blocking injection scan, log-only) |
| Data access | Daemon talks to Supabase **only through the app's HTTP APIs** — never direct Postgres |
| Database | Managed Supabase project per client |
| Deployment | docker-compose (app + daemon [+ Caddy]), idempotent VPS bootstrap script |

## Execution order

| PRP | Package | Depends on |
|---|---|---|
| [01-daemon-core-chat.md](completed/01-daemon-core-chat.md) | Skeleton + agent engine + `/chat/stream` SSE core | — |
| [02-turn-lifecycle.md](completed/02-turn-lifecycle.md) | Delivery guarantees: resume, ack/complete, interrupt, interactive questions | 01 |
| [03-tools-security-synthesize.md](completed/03-tools-security-synthesize.md) | Agent tools (tasks/calendar/finances/notify) + security layer + `/synthesize` | 01, 02 |
| [04-cron-scheduler.md](completed/04-cron-scheduler.md) | Declarative cron scheduler + `/schedule` surface | 01–03 |
| [05-telegram-voice-media.md](completed/05-telegram-voice-media.md) | Telegram channel + voice I/O + media + `/tts` | 01–03 |
| [06-deploy-vps.md](completed/06-deploy-vps.md) | Docker, compose, VPS bootstrap, observability hardening | 01–05 |

Each package leaves the combined system runnable: app (`npm run dev`) + daemon
(`npm run dev -w daemon`) and verifiable end-to-end per its acceptance section.

## Folder layout

- `PRPs/*.md` at the top level — **not yet implemented** (proposed/planned).
- `PRPs/completed/` — every PRP and epic that has fully shipped, kept for
  historical reference and cross-linking. Moving a PRP here is just
  bookkeeping — it doesn't change its content beyond fixing an occasional
  stale status line found during the move (see PRP 16's history for an
  example: shipped across 6 commits but the file's own status blockquote was
  never updated until this reorganization).
- `PRPs/completed/epics/` — closed epics (see below), each still in its own
  subfolder with its own `README.md` + ordered sub-PRPs.

## Epics in flight (`epics/`)

A new epic starts here (`PRPs/epics/`) and moves to `completed/epics/` when
every sub-PRP has shipped.

| Epic | Goal |
|---|---|
| [epics/agent-blueprint-taxonomy/](epics/agent-blueprint-taxonomy/) | Ships the vocabulary decided in `docs/AGENT-TAXONOMY.md`: the autonomy catalog's `skills[]` (really job titles like "Billing Manager") become **Agent Blueprints**, with an explicit `agent_fleet_config.blueprint_ids` link replacing the fuzzy `match-skill-coverage.ts` guess. Naming + linkage only — the hiring flow and the separate `public.agents` rename are deliberately out of scope. 4 PRPs. |
| [epics/agent-blueprint-hiring-flow/](epics/agent-blueprint-hiring-flow/) | The deferred payoff of the epic above: a "Hire" button on an open blueprint's drawer that scaffolds a draft `agent_fleet_config` row (owner/admin only, one blueprint per hire, always a new agent), a dedicated review-and-activate screen, and `CoverageView` reframed from deployed/planned/unfulfilled badges into a filled/in-progress/open hiring report. Depends on `agent-blueprint-taxonomy` shipping first. 4 PRPs. |
| [epics/board-teammates-rename/](epics/board-teammates-rename/) | Renames `public.agents` (the Kanban AI-teammate roster — the third "agent" collision) to `public.board_teammates`: a real Postgres table rename plus the app-side references. Research for this epic found a wider blast radius than `docs/AGENT-TAXONOMY.md` §8 estimated — 7 tables carry a foreign key into this table, not just "5 files" — and deliberately scopes the rename to the table only, not its dependents' FK column names. Pure hygiene, no urgency. 2 PRPs. |
| [epics/software-dev-department/](epics/software-dev-department/) | Adds **Software Development** as a first-class 8th department to the business autonomy catalog (`software-dev`, indigo) rather than burying code work under Operations or Back Office: its own jobs/skills across the 4 waves (architecture and specs → feature code → automated tests and review → deploy), dedicated agent personas and MCP tooling (`github`, code search, test runners) with their own RBAC boundary, and the radial map recalculating its step angle from 360°/7 to 360°/8. 4 PRPs. |

## Epics (post-v1, grouped under `completed/epics/`)

Larger bodies of work that build on the v1 daemon. Each epic folder has its own
`README.md` (goal, verified ground truth, fixed decisions) plus ordered sub-PRPs.
All below are closed — a new epic starts at the top level (`PRPs/epics/`)
until it's fully done, then moves into `completed/epics/` like these.

| Epic | Goal |
|---|---|
| [epics/autonomy-family-mode/](completed/epics/autonomy-family-mode/) | Made `autonomy.mode = 'family'` a real mode instead of a `ReservedModeNotice`: a second full catalog (7 household departments, 84 jobs, 41 skills, ~1,500 bilingual prose fields, 100% authored both locales) behind the `buildCatalog(mode)` seam, catalog-scoped board state (`autonomy_job_state`/`_events` gain a `catalog` column, each mode's progress independently scoped and surviving a flip), and a mode-aware fleet (`agent_fleet_config.mode` + each cron's `mode`, both nullable — the fleet running today is carried into every mode via "absent means every mode," so flipping to family never deactivates a working installation). Found and fixed two real defects beyond the epic's own scope along the way: a `useAutonomyState` staleness bug on an in-place mode change, and a `POST /agents/reload` handler that refreshed the agent registry but never resynced the cron scheduler against the new mode. Also corrected `AGENTS.md`'s stale claim that `daemon/agents.json` is the fleet's source of truth (Supabase-backed since the completed `13-agent-fleet-supabase-config` PRP) — a side finding from this epic's discovery phase, not something the epic set out to fix. 7 PRPs. |
| [epics/autonomy-map/](completed/epics/autonomy-map/) | A business-only board of AI jobs-to-be-done — 7 departments × 165 jobs on a matrix of autonomy level × rollout stage, rebuilt from the reference pack in `docs/skilltree-reference/` in this app's design system. Ships as a new `installation_modules` module that is **off by default** (families don't get it; nothing existing changes), with per-installation shared status/notes and — the part the source has no concept of — each job optionally **linked to the real skill/agent/cron in this installation that implements it**, so "live" is evidenced by actual invocation counts rather than a ticked checkbox. All prose is rewritten in `es`+`en`, 100% coverage both locales (the source's copy never ships). The agent operates it via `query_jobs`/`update_job_status`/`link_job`, and "build this job" opens a prefilled brief that files work under a real board project. CHART view only — the radial MAP view is a deferred, separate go/no-go. 8 PRPs. |
| [epics/autonomy-radial-map/](completed/epics/autonomy-radial-map/) | The deferred MAP view from the epic above: a two-state zoomable polar-coordinate wheel for `/autonomia` — 7 department constellations (`sky`) zooming into a per-department 182° fan (`fan`), continuous scroll-to-zoom doubling as navigation between the two, fill-weight autonomy encoding (the opposite of the board's). Implemented outside the usual loop; `autonomy-map-hardening` closed the resulting gaps (wheel rotation never reaching the hubs, the fan's span and fit-to-container scale, an i18n allowlist exemption instead of a translation, a dead entrance animation) — see this epic's own PRP status blocks for exactly what shipped vs. what the hardening pass corrected. 4 PRPs. |
| [epics/autonomy-skills-catalog/](completed/epics/autonomy-skills-catalog/) | A standalone Skills catalog for `/autonomia` — the 78 canonical skills from `catalog.json`, grouped/filterable/searchable, cross-referenced against the live fleet inventory (`GET /api/deck/overview`) to show which are deployed vs. planned vs. unfulfilled, with a detail drawer doing the reverse lookup (which catalog jobs need this skill). Implemented outside the usual loop; `autonomy-map-hardening` closed the resulting gaps (the fleet fetch wasn't gated for `member` sessions, and a sprouted skill dot on the map discarded its own id instead of deep-linking here). 3 PRPs. |
| [epics/autonomy-map-hardening/](completed/epics/autonomy-map-hardening/) | Remediation for the two epics above (F1–F12, evidence-based — compiled CSS greps, `git log` history, worst-case catalog math, not just a code read): a design-token family that resolved to nothing at runtime, an i18n allowlist exemption granted instead of a translation (plus the 5 real violations closing that exemption's own blind spot surfaced elsewhere in the app), the wheel's rotation never reaching the department hubs, the fan's span and its fit-to-container scale, sky and fan disagreeing on the job count, a hydration mismatch, an idle physics loop that never parked, a fleet-inventory fetch that wasn't role-gated, a map→catalog skill link that discarded its own id, a coverage-match heuristic that called a 2-stopword overlap "deployed," and a job-entrance animation that never actually animated. No new features — every fix is presentation, state, or copy; the catalog and schema are untouched. 3 PRPs. §5 of PRP 03 (a live browser QA pass) did not run — no test credentials in this environment, documented in that PRP's own status block rather than skipped silently. |
| [epics/multi-agent/](completed/epics/multi-agent/) | A fleet of named agents (scoped tools/skills, agent→agent delegation) + multi-user access so members/family can chat with a scoped agent. Stays single-tenant. |
| [epics/i18n/](completed/epics/i18n/) | Internationalization: `next-intl` foundation, string externalization, and locale for the agent/formatting/notifications. Spanish stays the default. |
| [epics/command-deck/](completed/epics/command-deck/) | `/deck` — Home dashboard, Skills/Agents/Crons library, fleet+projects Map, Sessions (transcript viewer + resume), Projects, Timeline heatmap, Recall (keyword + Ask mode). |
| [epics/family-finance/](completed/epics/family-finance/) | Statement-driven household finances: drop a PDF (bank/card/investment/mortgage/car loan) and a dedicated `finance` agent turns it into a document record, deduped ledger movements and a brain memory. Liabilities enter net-worth math, a generic `installation_modules` table gates the surface per installation (off / family / business) and carries a **configurable base currency** (the old `*_mxn` fields were MXN-normalized values, not just labels). `/finanzas` became rail-navigated, and a comparison/forecast layer landed — category movers, upcoming commitments, net worth over time, debt payoff — with subscription drift **pushed** via a monthly Telegram digest rather than buried in a dashboard. 8 PRPs, PRs #2-#9. |

## Completed standalone PRPs

Single-package fixes/extensions to the v1 daemon that don't warrant their own epic folder. All shipped — see `PRPs/completed/`.

| PRP | Goal |
|---|---|
| [07-cron-management.md](completed/07-cron-management.md) | Fix "Run" giving no feedback (missing `running` status handling + premature refetch) and add the runtime edit/create/delete capability PRP 04 never built — cron jobs are currently only editable by hand-editing `daemon/crons.json` and restarting the daemon. |
| [08-telegram-daily-briefing.md](completed/08-telegram-daily-briefing.md) | A new daily cron job pushes a tasks/calendar/finances digest straight to Telegram (reusing `TELEGRAM_ALLOWED_USER_IDS`), independent of the existing chat-thread/push-notification `daily-briefing` job. Daemon-only change, no app-side work. |
| [09-local-events-digest.md](completed/09-local-events-digest.md) | A daily cron job scrapes app-configured webpages (WebFetch) for local events, dedups against a new table, and pushes new events to Telegram via a new scoped `events-scout` agent + `local-events-scout` skill. New Supabase tables + Settings UI for configuring URLs/interests/location/ages — generic across installation types (family, individual, or business), not just households with kids. |
| [10-settings-tabs-and-agents-config.md](completed/10-settings-tabs-and-agents-config.md) | Reorganizes `/settings` into tabs (general/workspace/integrations/agents) and adds a new Agents tab: edit an existing agent's model/effort/default/tools/skills/delegation from the UI, backed by new daemon `GET /agents/config` + `PUT /agents/:id` endpoints and a registry hot-reload (agents.json never hot-reloaded before this). Persona text stays read-only; create/delete agents and per-member agent access are explicitly future phases. |
| [11-brain-cron-ingestion-bug.md](completed/11-brain-cron-ingestion-bug.md) | Fixes the Artificial Brain (Acciones room) showing every cron organ as "no corrió" despite crons actually running: `/api/openclaw/event`'s agent-resolution hard-fails and silently drops the `conversations` row when the unrelated legacy `public.agents` (Kanban teammates) table is empty, even though cron/chat logging never needed a resolved agent (`conversations.agent_id` is nullable). Also logs the swallowed daemon-side failure reason and de-hardcodes a permanently-stale "since 6 jul 2026" cost string. Shared-code bug — affects every installation. |
| [12-neuronas-claude-memory-format.md](completed/12-neuronas-claude-memory-format.md) | Teaches the Neuronas room's parser (`graph.ts`) a second, auto-detected root shape matching Claude Code's real, already-in-use auto-memory format (flat directory, `metadata.type` in nested frontmatter, `MEMORY.md` index, `[[wiki]]` links keyed by a `name:` slug that can differ from the filename) — the documented `.claude/memory/{type}/*.md` subfolder layout never matched what the actual feature writes to disk. Existing nested-subfolder/knowledge-compiler mode untouched. |
| [13-agent-fleet-supabase-config.md](completed/13-agent-fleet-supabase-config.md) | Moves the agent fleet's source of truth from the git-ignored, rebuild-only `daemon/agents.json` to a new `agent_fleet_config` Supabase table, so an owner/admin can create/edit/disable agents (including persona text, previously read-only) from Settings with no file edit, server access, or daemon rebuild — a newly created agent reaches the chat picker via a near-instant reload signal. Folds the hardcoded `src/lib/agent-access.ts` role→agent map into the same table. Amends the closed multi-agent epic's file-based fixed decision; fully backward-compatible (zero rows ⇒ today's single-default-agent behavior; legacy `agents.json` still works as a fallback). |
| [14-telegram-forum-topic-delivery.md](completed/14-telegram-forum-topic-delivery.md) | Lets a cron job publish to a Telegram group/supergroup — including a specific forum topic (`message_thread_id`) — instead of (or in addition to) DMs to the allowlist. Declarative per-job config (`telegram: {chatId, threadId}`), editable from `/cron`; explicit destination replaces the DM broadcast. Live-verified against a real supergroup + topic. |
| [15-modal-edit-and-toast-feedback.md](completed/15-modal-edit-and-toast-feedback.md) | Adds a reusable `Modal` + `ToastProvider`/`useToast` so edit flows and background actions get consistent confirm/cancel dialogs and success/error feedback instead of silent no-ops or `window.confirm`. |
| [16-board-projects.md](completed/16-board-projects.md) | Adds projects as a grouping dimension over `/board`: create/filter/close-with-metrics from the UI, quick-add tasks, and the agent can operate projects entirely via chat. The Command Deck's Projects view (epic `command-deck`, PRP 05) builds on this. |
| [17-daemon-single-instance-lock.md](completed/17-daemon-single-instance-lock.md) | Adds a lock file so a second daemon process (e.g. an accidental double-start) refuses to run against the same data dir instead of silently corrupting cron/session state. |
| [18-deck-library-nav-indent-fix.md](completed/18-deck-library-nav-indent-fix.md) | Fixes the Command Deck rail's collapsible Library group (Skills/Agents/Crons) rendering with no visible indent despite the `nested`/`pl-7` code already being there — `globals.css`'s `.nav-item` padding shorthand was silently overriding the Tailwind utility via cascade order. Replaces it with a dedicated `.nav-item-nested` class that wins on specificity. |
| [22-chat-agent-panel.md](completed/22-chat-agent-panel.md) | Promotes agent selection in `/chat` from a hidden `Users`-icon dropdown to a persistent, Command-Deck-style panel: a two-tier left sidebar (agents pinned above conversations) on desktop, a drawer section + agent-aware header chip on mobile, selecting an agent starts a new conversation with it, and config-editable per-agent avatars/colors (`agent_fleet_config` → daemon `/agents` → `/api/chat/agents` → Settings editor) with a derived color+initial fallback. |
| [23-spending-explorer.md](completed/23-spending-explorer.md) | **✅ Implemented (2026-07-27).** A Chase-style spending view for `/finanzas`: calendar periods (year/month/custom) alongside today's rolling windows, a sortable category table with percent-of-total and a prior-period delta, a donut, year-over-year bars, drill-down into a category's movements, and a real filter model (period/account/category/type/source/text) that round-trips through the URL and the CSV export. Two things the PRP puts up front: only checking statements have been ingested, so 89% of 2026 "spending" sits in `otros` and the purchases live on the un-ingested card statements; and 94% of this household's outflow is `pago_deuda`, so the view carries a three-figure outflow band (spending / debt payments / transfers) rather than Chase's spending-only headline. |
| [24-investments-view.md](completed/24-investments-view.md) | **✅ Implemented (2026-07-30, PR #15).** Investment tracking for 401k/HSA/Roth/brokerage/crypto: an `investment_subtype` column + a dedicated Inversiones view (per-subtype totals, grouped accounts, the close's date on screen). Deliberately balance-only — no holdings/ticker/shares/live prices, the scope the owner picked. What the PRP puts up front: **this installation has zero snapshots**, so Investments *and* the whole Balance view render empty today regardless of accounts — and the daemon has no `add_snapshot` tool (nor `add_recurring`), so the agent cannot create one. Building the view without that write path would ship a third empty screen telling the user to ask an agent that can't comply, exactly like the Cobros Fijos empty state does today. Also covers the duplicate-account cleanup a first close depends on, and the statement-ingestion rule that a 401k statement yields a balance, not contribution/gain movements. |
| [25-capabilities-hub.md](completed/25-capabilities-hub.md) | **✅ Implemented (2026-07-30).** A `/capabilities` hub (Integrations · Skills · Agents · MCP · Automations · Credentials) plus a sidebar reshuffle that drops Capabilities, Calendar and Settings into a labelled bottom block. Mostly a **consolidation, not a build**: three surfaces currently show the same three things — `/deck` lists Skills/Agents/Crons read-only, `/settings` edits agents, `/ops` edits crons — so nobody knows which one is authoritative. Locked scope: Capabilities absorbs the config surfaces and `/deck` stays the observatory (look vs. touch); MCP is an honest coming-soon placeholder; Credentials is read-only set/missing status that never returns a value, and reports "couldn't reach the daemon" rather than marking everything absent; the integration grid carries the 5 real ones plus a clearly-marked backlog, with a hard rule that any card with an action button must actually work today. Also folds `/ops` into `/deck` rather than Settings (logs are "what happened", not "what you configure") and merges the orphaned `/conversations` route — which nothing in the app links to — with `/ops`'s duplicate view of the same table. |
| [26-model-catalog-freshness.md](completed/26-model-catalog-freshness.md) | **✅ Implemented (2026-07-31).** Makes the app notice new Claude models on its own. Today the catalog that feeds all three model pickers is a hand-written 4-entry array whose flagship is `claude-opus-4-8` — Opus 5 already exists, and there is no path by which this repo could have found out. A second, already-diverged list lives in the app (`model-store.ts`: 7 ids, 4 of which the daemon catalog doesn't have). Design: one leaf module owns the curated catalog + `DEFAULT_MODEL`, the daemon merges it with a cached `GET /v1/models` lookup (only ids *newer* than the newest curated one get appended, so the picker doesn't become a dumping ground for 2024 models), and no key / a failed call falls back to curated while **saying** it couldn't ask — never rendering "couldn't check" as "nothing there". Locked with the owner: agents are **told** a newer model exists, never switched automatically; factory default moves to `claude-opus-5` with 4.8 kept as legacy. Also fixes two honesty bugs the change would otherwise expose: a `<select>` that silently displays the wrong model when the stored id isn't in the catalog, and a new-agent form that submits `model: ''` when the daemon is down. |
| [27-usage-and-limits.md](completed/27-usage-and-limits.md) | **✅ Implemented (2026-07-31).** A "Consumo" view in `/deck` answering "how much have we used, and how close are we to the wall". Opens with the finding that reframes it: this installation authenticates with `CLAUDE_CODE_OAUTH_TOKEN` (a subscription), so the `costUsd` already stored — **$46.71 over 2 days** — is an API-rate *equivalent*, not money anyone charged; the real constraint is the 5-hour / 7-day rate-limit windows. The SDK already exposes exactly that (`rate_limits`, `subscription_type`, `modelUsage`, plus a push `rate_limit_event`) and the daemon reads none of it. Also documents two data bugs a dashboard would amplify: `inputTokens` is massively undercounted (4K in vs 510K out — `cache_read`/`cache_creation` tokens are dropped in `translate.ts`), and **351 of 392 cron rows are errored `finance-ingest` runs carrying no usage at all**, so any weekly "total" is a floor and the screen has to say so. Locked scope: rate-limit utilization is the headline with USD-equivalent as a labeled reference, a dedicated Deck view plus a Home strip, and a Telegram alert at threshold — but nothing ever pauses itself. |

## Proposed standalone PRPs (not yet started)

Written and ready to hand to an agent, but not yet implemented — kept at the top level of `PRPs/` until they ship, then they move into `completed/`.

| PRP | Goal |
|---|---|
| [19-family-scouts-school-comms.md](19-family-scouts-school-comms.md) | **Proposed.** Generalizes PRP 09's scout pattern into a reusable `scouts` module (N watchers, each with its own URLs, context, dedup namespace, and Telegram group/topic destination via PRP 14), with a school-communications scout for one of the kids as the first instance. Blocked on two owner inputs: the school URL(s) + whether they're login-gated, and the target chat id. |
| [20-health-appointments-digest.md](20-health-appointments-digest.md) | **Proposed.** Upcoming doctor-visit digest + day-before reminders for a kid, delivered to a Telegram group. Track A (core, zero new schema): a `health-aide` agent + `health-appointments` skill reading the existing calendar mirror by title convention, two cron jobs. Track B (optional, config-only once PRP 19 lands): a portal scout if the clinic exposes a public page. |
| [21-family-os-discovery.md](21-family-os-discovery.md) | **Proposed.** Discovery/docs PRP: map the framework's primitives (agents/crons/skills/board/calendar/finances/brain/Telegram topics/Deck) onto 9 family-management areas, producing `docs/FAMILY-PLAYBOOK.md` (works-today / config-away / needs-PRP verdict per area), a prioritized S/M/L backlog agreed with the owner, and example fleet config for anything that's pure configuration. |

## Ground-truth files (read before implementing anything)

- `docs/AGENT-SERVER.md` — the app↔daemon contract overview.
- `src/features/chat/hooks/useChat.ts:132-163` — **the authoritative SSE event union** the chat UI parses. `translate.ts` must emit exactly these shapes.
- `src/features/chat/hooks/useChatHistory.ts` — expected `/sessions` + `/sessions/:id/messages` shapes.
- `src/app/api/chat/complete/route.ts` — turn persistence contract (turnId dedupe, `sdk:` sessions, push rules).
- `src/app/api/openclaw/event/route.ts` + `src/types/openclaw.ts` — run bus routing (`business-os` vs `cron` vs Kanban).
- `src/app/api/cron/runs/route.ts` — cron history joins `conversations.prompt === jobId`.
- `docs/CALENDAR-AND-CRONS.md`, `docs/ARTIFICIAL-BRAIN.md`, `docs/FINANCES.md` — module contracts the tools call.

## Hard rules (violating these breaks the app silently)

1. SSE frames are `data: {json}\n\n`, stream ends `data: [DONE]\n\n`, keepalives are SSE comments (`:ka\n\n`). The `usage` event must be emitted **before** `result`.
2. Chat-turn run-bus events use `source: 'business-os'`. Cron events use `source: 'cron'` **and `prompt` = the cron job id** (it is the history join key). Omitting `source` triggers the Kanban task lifecycle — never do that for chat turns.
3. Every `/api/chat/complete` post must carry `turnId` (the unique index on `(metadata->>'turnId', role)` is the double-persistence guard).
4. Calendar writes go through `POST /api/calendar/agent` (the app owns the `gog` bridge + mirror). Never shell out to `gog` from the daemon.
5. Bearer `OPENCLAW_GATEWAY_TOKEN` on every HTTP call, both directions.
