# Epic: Command Deck — the operation's observatory

> **Status: DONE (2026-07-26).** All 7 PRPs shipped, each on its own branch,
> merged to fork `main`, and PR'd to `custsees/business-os-custsees`
> (#18–#24). Read each PRP's own status blockquote for what changed from the
> original plan while building it — the interesting deviations are the
> honest ones: PRP-01's transcript scoping fix, PRP-05's correction that
> Sessions reads the daemon's own inventory rather than the `conversations`
> table, PRP-06's discovery that Ask mode needed no new daemon route, and
> PRP-07's real bugs found in a live browser QA pass (not simulated).

One surface where the owner finally **sees** the entire operation: every skill,
agent, cron job, session, and project this installation owns — with live charts,
a searchable library, an org-chart map, a timeline heatmap, and natural-language
recall over the whole history. Jarvis-grade presentation, zero new
infrastructure: it reads what the daemon and Supabase already know.

## Scope decision (fixed, agreed 2026-07-25)

| Decision | Choice |
|---|---|
| Data universe | **business-os only** — the daemon's skills (`daemon/skills/`), the Supabase agent fleet (`agent_fleet_config`), cron jobs (`crons.json` + `cron-state.json`), daemon SDK sessions + the `conversations` table, and board projects. NOT the machine's `~/.claude` Claude Code ecosystem. |
| Placement | **New surface in the main app** (`/deck`), owner/admin-gated via `src/lib/permissions.ts`, one new entry in `NAV_LINKS` (`src/shared/components/SidebarNav.tsx:28`). Works identically on local dev and VPS because every data source is reachable via Supabase or the daemon HTTP API. |
| Resume UX | **View + launch**: read any past session transcript in-app; "Resume" continues that conversation in `/chat` (the daemon already maps chatKey→SDK session, `daemon/data/sessions.json`). |
| Keep-alive | **Windows Task Scheduler + production builds** for local installs; VPS already has `restart: unless-stopped` via docker compose. |
| Theme | Reuse the existing `ThemeProvider` + `ThemeToggle` (`src/shared/contexts/theme-context.tsx`, `src/shared/components/ThemeToggle.tsx`) — light/dark already exists app-wide; the deck surfaces the toggle prominently and its charts must honor both themes. |
| Charts | **recharts** (already a dependency, `package.json`) for time-series/bars; the Map reuses the **d3-force** pattern from `src/features/cerebro/components/GraphCanvas.tsx`. No new chart deps. |
| i18n | Every new UI string via next-intl (`src/messages/{es,en}.json`), `npm run i18n:lint` clean per phase. |
| Upstream | Feature lands in `custsees/business-os-custsees` (this is framework code, no installation data). One PR per phase, same pipeline as PRPs 15–17. |

## Why "Deck" and how it's organized

The reference the owner supplied is a sidebar with a workspace header, a Home
entry, and collapsible sections containing related child views (e.g. a "Voice
Agents" group holding Agents / Call History / Phone Numbers / Channels). We
adopt that **organization** (not its content): the main app sidebar gets a
single **Deck** entry; inside, the deck renders its own secondary rail:

```
DECK
├── Home          live charts: activity, usage by category, streak, top skills
├── Library       ▾ collapsible group
│   ├── Skills    searchable/filterable/sortable skill cards + usage stats
│   ├── Agents    fleet catalog: persona, model, tools, skills, delegation
│   └── Crons     jobs + last run/status (reads the same data /ops uses)
├── Map           org-chart of agents (delegation edges) / skills by domain,
│                 toggle to see board projects the same way
├── Projects      board projects with activity + open-task stats
├── Sessions      every conversation, transcript viewer, Resume → /chat
├── Timeline      date-wise heatmap, project by project / agent by agent
└── Recall        keyword search + plain-language question → right session
```

A **Re-scan** button in the deck header triggers a fresh inventory scan
(daemon-side) and invalidates caches — everything above refreshes.

## Architecture in one paragraph

The **daemon** is the only process that can see `daemon/skills/`, `crons.json`,
`cron-state.json`, `sessions.json`, and the SDK transcripts, so it grows a
**deck inventory module** (PRP-01) that scans those sources, aggregates usage
stats (tool/skill invocation counts parsed from SDK transcript `tool_use`
blocks), and serves them over new authenticated endpoints. The **app** adds
thin `/api/deck/*` proxy routes (service-role reads of `conversations`,
`agent_fleet_config`, `tasks`, `projects` + daemon proxy calls) and the `/deck`
surface consumes only those routes — per the house rule that owner data always
flows through server-side API routes (Tauri has no browser session).

## PRPs (phases — one push + one origin PR each)

| # | PRP | Delivers |
|---|---|---|
| 01 | [Deck data layer](01-deck-data-layer.md) | Daemon inventory scanner + `/deck/*` daemon endpoints + app `/api/deck/*` routes + shared types + tests |
| 02 | [Shell + Home](02-shell-and-home.md) | `/deck` route, permissions, sidebar entry, deck rail, Home charts (activity, categories, streak, top skills), re-scan button, animations |
| 03 | [Library: Skills + Agents + Crons](03-skills-agents-library.md) | Search/filter/sort card grids, detail modals (reuses `Modal`), usage stats per card, shipped-vs-custom classification |
| 04 | [Map](04-map.md) | Org-chart of agents+skills by domain (d3-force), toggle to projects view |
| 05 | [Sessions + Projects + Timeline](05-sessions-projects-timeline.md) | Sessions list + transcript viewer + Resume-in-chat, Projects view, GitHub-style heatmap |
| 06 | [Recall](06-recall.md) | Keyword search over all conversations + natural-language question routed through the daemon to find the right session |
| 07 | [Keep-alive + docs + QA](07-keepalive-docs-qa.md) | Task Scheduler startup scripts, full docs sweep (AGENTS.md, README, docs/COMMAND-DECK.md, DEPLOY.md), end-to-end click-through QA of every view, final upstream PR |

Order matters: 01 unblocks everything; 02 gives the shell the rest mount into;
03–06 are independently shippable views; 07 closes.

## Ship pipeline per phase (same as PRPs 15–17)

1. Branch off `main` → implement → `npm run typecheck` (app + daemon),
   `npm run i18n:lint`, `npm run build`, `npm test -w daemon`.
2. Per-phase QA of the new view (documented in each PRP's Acceptance).
3. Commit → merge `--ff-only` to fork `main` → push → PR to
   `custsees/business-os-custsees`.

## Epic-level acceptance (the bar for "done")

- Every view renders real data from this installation, in both themes, in both
  locales, with an honest empty state when a source has no data.
- Re-scan visibly refreshes counts without a daemon restart.
- A newcomer can read `docs/COMMAND-DECK.md` and understand every number on
  the screen (what counts as an "invocation", where streak comes from, etc.).
- The app + daemon come back on their own after a reboot (local: Task
  Scheduler; VPS: compose restart policy) — verified by actually rebooting.
- Full click-through QA pass on every view (PRP-07) with bugs fixed, plus all
  existing test suites green.
