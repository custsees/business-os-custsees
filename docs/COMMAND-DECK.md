# Command Deck

**The whole idea in three lines:**

1. Everything your agent fleet *did* — sessions, conversations, logs, cron
   runs, activity over time — lives at `/deck`, one screen, always current.
2. It reads what already exists (the daemon's own files, your Supabase data)
   — nothing new to maintain, nothing that can drift from reality.
3. If a number looks wrong, it's either stale (hit **Re-scan**) or the
   daemon is offline (there's a chip for that) — never a guess.

Owner/admin only (`src/lib/permissions.ts`).

> **Deck vs. Capabilities (PRP 25).** Skills, Agents and Automations (crons)
> used to live here as read-only mirrors of editors that lived elsewhere —
> `/deck` showed them, `/settings` and `/ops` let you change them, and nobody
> could tell which list was the real one. They moved to
> [`/capabilities`](CAPABILITIES.md) in full: Deck is now strictly the
> **observatory** (what happened), Capabilities is where you **configure**
> anything (what the fleet can do). If you're looking for the skills catalog,
> the agent editor, or the cron list, that's where they are now.

---

## Views

The rail (a horizontal strip on mobile) groups nine stops under Home,
Activity, and Explore:

| View | What it shows |
|---|---|
| **Home** | KPI strip (agents/skills/crons/sessions), a compact usage strip, a 30/90-day activity chart, your streak, usage by category, top skills |
| **Sessions** | Every SDK conversation the daemon has on disk, with a transcript viewer and a **Resume in Chat** button |
| **Conversations** | The `conversations` table (every source: web chat, Telegram, cron) with search, favorites, and sortable columns — folded in from `/ops` in PRP 25 |
| **Logs** | The daemon's lifecycle event stream (turn start/end, tool calls, errors) — folded in from `/ops` |
| **Timeline** | A GitHub-style heatmap of the last 90 days — conversations, tasks completed, cron runs |
| **Usage** | Rate-limit utilization (5-hour/7-day windows), a USD-equivalent cost breakdown by cron job/model/source, and a coverage note — see "Cupo, not dollars" below (PRP 27) |
| **Map** | The fleet as an org-chart (agents → skills, delegation arrows) — or toggle to Projects mode (projects → tasks). Clicking an agent/skill node now sends you to its tab in Capabilities |
| **Recall** | Search your whole history by keyword, or ask a plain-language question and let the agent search it for you |
| **Projects** | Board projects with a done/open ratio and a link to `/board` |

**Sessions vs. Conversations is the one pair worth pausing on** — same noun
in Spanish, genuinely different data. Sessions are SDK runtime sessions
(`sdkSessionId`, resumable, transcript files under `AGENT_HOME`). Conversations
are Supabase's `conversations` table (every channel, not just the SDK). Two
views, two names, on purpose — see the FAQ below for exactly where each one
stops overlapping the other.

## What the numbers actually mean

- **Sessions** (per agent) — conversations where the daemon's session map
  (`daemon/data/sessions.json`) still remembers which agent ran it. A
  transcript the SDK still has but the map has forgotten shows up with no
  agent attribution — it still counts as a session, just an orphaned one.
- **Streak** — consecutive days (in the daemon's `CRON_TZ`) with at least one
  conversation or completed task. **Cron runs don't count toward a streak** —
  a scheduler that keeps itself alive isn't the same as you doing something.
- **Resumable** (Sessions) — the daemon's `sessions.json` still maps that
  transcript to a live chat key. If a mapping was pruned or the transcript
  predates it, the session is "view only": you can read it, but Resume has
  nowhere to send you.
- **Daemon offline** — the app tried to reach the daemon and got nothing
  back. Every number that depends on the daemon (the Home KPI strip, Sessions,
  Map) is simply absent, not guessed at zero. Conversations and Logs read
  Supabase directly, so they keep working even if the daemon is down.

For what "Invocations" and "shipped vs. custom" mean on a skill, see
[`CAPABILITIES.md`](CAPABILITIES.md) — that's the Skills tab's own doc now.

## Usage: cupo, not dollars (PRP 27)

This installation authenticates the SDK with `CLAUDE_CODE_OAUTH_TOKEN` (a
Claude subscription), not an `ANTHROPIC_API_KEY`. That changes what the Usage
view's numbers mean:

- **The headline is rate-limit *utilization*** — the SDK's own 5-hour/7-day
  windows, fetched live (cached 5 min) via a control request on an ephemeral,
  never-actually-prompted session. That's the real constraint on a
  subscription plan.
- **The USD figure is a cost-*equivalent*, never a charge.** The SDK reports
  `total_cost_usd` regardless of auth method — on a subscription that number
  is "what this would have cost at API rates," and the view always labels it
  that way. It's still useful for comparing *what* consumes (a cron job
  eating 90% of the total is worth knowing), just never phrased as money spent.
- **The total is a floor, not a claim of completeness.** The Coverage block
  says how many runs in the window carry no usage data at all — errored cron
  runs report nothing, so a job failing repeatedly (visible in Logs) silently
  drops out of any total unless you check coverage.
- Three distinct "can't show you a number" states, never collapsed into one:
  daemon unreachable, this installation doesn't use a subscription plan (rate
  limits genuinely don't apply — not an error), and the SDK's usage endpoint
  is unavailable (it's explicitly experimental upstream).

## Data flow

```
┌─────────────┐   GET /deck/inventory    ┌──────────────────────┐
│   daemon     │ ───────────────────────▶│  /api/deck/overview   │
│ (skills.json,│   POST /deck/scan        │  (merges with Supabase │──▶ /deck (UI)
│  crons.json, │◀───────────────────────  │   activity/streak/    │
│  SDK         │   GET /deck/sessions/    │   source usage)        │
│  transcripts)│   :id/transcript         └──────────────────────┘
└─────────────┘
```

The **daemon** owns the filesystem-only truth: `daemon/skills/*/skill.json` +
`SKILL.md`, `crons.json` + `cron-state.json`, `sessions.json`, and the Agent
SDK's own transcript files (`~/.claude/projects/...` under `AGENT_HOME`). It
exposes three bearer-gated endpoints (`daemon/src/http/routes/deck.ts`):

- `GET /deck/inventory` — the full snapshot (skills, agents, crons, sessions, tool usage)
- `POST /deck/scan` — same, but forces a full re-scan first (see below)
- `GET /deck/sessions/:sdkSessionId/transcript` — one normalized transcript

The **app** never talks to the filesystem directly — it calls those three
endpoints server-to-server (`OPENCLAW_GATEWAY_TOKEN`) and merges the result
with what only Supabase knows (conversation timestamps for the activity
chart/streak, board projects/tasks, the full-text search index). Every
`/api/deck/*` route requires an owner/admin session — see `src/lib/deck-auth.ts`.

**This contract didn't change in PRP 25** — `/deck/inventory` still returns
skills/agents/crons alongside sessions, and `/api/deck/overview` is still the
one place that data gets fetched. What moved is only which UI *consumes*
which slice of it: the Home KPI strip and Map still read `inventory.agents`/
`.skills`/`.crons` for counts and the org-chart, but the actual Skills
catalog UI (search/filter/detail cards) now lives in Capabilities, reading
the exact same `overview.inventory.skills` array from there instead. Agents'
real editor (`AgentsTab`) was never sourced from this endpoint at all — it
always read `/api/settings/agents` directly; only Deck's now-deleted
read-only mirror used the inventory's `agents[]`.

**Transcript scoping**: the SDK's `listSessions()` returns every transcript
under the daemon's home directory. On a developer machine where that happens
to be the same account running Claude Code interactively, that would leak
the human's own coding sessions into the inventory — the scanner filters to
`cwd === AGENT_HOME` (`daemon/src/deck/transcripts.ts`) so only the agent's
own conversations ever appear.

## Re-scan

The daemon caches parsed transcript stats (`DATA_DIR/deck-scan-cache.json`,
keyed by file size + mtime) so a normal load only re-parses what changed.
**Re-scan** in the header forces a full rebuild — use it after adding a new
skill file by hand, or if a number looks stuck. It's a filesystem operation
only; it never touches Supabase, so board/session activity data refreshes on
its own the next time you load Home (or Sessions/Timeline).

## Demo mode

The Deck no longer has its own toggle — since the `demo-mode` epic
(2026-08-16), it shares the single app-wide switch at
`Settings → Demo mode` (see `docs/DEMO-MODE.md`). With it on, a
deterministic, fully-populated fake dataset (`src/features/deck/lib/mock.ts`,
bilingual as of that epic) swaps in — every widget, every view, no real data
required, no request to `/api/deck/overview` at all. It's there to review the
design on a fresh installation with no history yet, or to see what the deck
looks like "full." It's clearly labeled (the shared `<DemoBadge />` in the
header) and still requires the owner/admin gate — it's a rendering aid, not a
public demo mode.

## Keep it running

See [`scripts/keepalive/README.md`](../scripts/keepalive/README.md) —
`npm run keepalive:register` sets up Windows Task Scheduler so the app and
daemon start on their own after a reboot, production builds only.

## FAQ

**Why don't Recall's search results link to a session in the Sessions view?**
They're built on two different, non-overlapping stores. Recall (Keyword and
Ask) searches Supabase's `conversations` table — the same table the
Conversations view reads (PRP 25) — the complete run log across every source
(web chat, Telegram, cron). Sessions reads the daemon's own SDK transcripts,
keyed by `sdkSessionId`. Neither store references the other's key, so a link
between Recall and *Sessions* would be fabricated, not real — Recall results
show their own snippet/date/agent/source instead. A link between Recall and
*Conversations* would be real (same table) but wasn't built in this PRP —
tracked as future work.

**Why does the Timeline only offer All/Conversations/Tasks/Cron-runs, not
per-project or per-agent series?** Those would need new daily-aggregation
queries this epic didn't build yet — the shipped series use only data
`/api/deck/overview` already fetches. Tracked as future work.

**A skill/agent/cron I know exists isn't showing up.** That's now
[`/capabilities`](CAPABILITIES.md), not `/deck` — Skills has its own Re-scan
equivalent (same daemon inventory, refreshed on load); Agents and Automations
read live from Supabase/`crons.json` on every visit, no re-scan needed. If a
skill specifically doesn't appear, check the daemon can see it (a
`skill.json`/`SKILL.md` pair) and that it's reachable (`GET /healthz`).

**Does the deck work on a fresh VPS install with no history?** Yes — every
widget has a designed empty state, and everything reads from this
installation's own Supabase project and daemon, not from any shared or
hardcoded source.

**Usage's total looks too low for how much a cron job actually runs.** Check
the Coverage block first — an errored run reports no usage at all (there was
nothing to bill), so a job failing repeatedly (visible in full in Logs) is
invisible to the cost total even though it burned real rate-limit cupo.
Coverage exists specifically to make that gap visible instead of silent.

## Connected Actions

The Deck may show read-only relationships between Agents, Skills, and connected
Actions plus safe invocation counts and last-use status. It never displays a
Connection URL, request payload/template, encrypted material, provider body,
or lifecycle controls. Follow an Action relationship back to **Capabilities →
Integrations** to manage it. Recall and synthesis deliberately receive no
connected-Action tools, so observing history cannot cause an external effect.
