# Command Deck

**The whole idea in three lines:**

1. Everything your agent fleet owns — skills, agents, cron jobs, sessions,
   projects — lives at `/deck`, one screen, always current.
2. It reads what already exists (the daemon's own files, your Supabase data)
   — nothing new to maintain, nothing that can drift from reality.
3. If a number looks wrong, it's either stale (hit **Re-scan**) or the
   daemon is offline (there's a chip for that) — never a guess.

Owner/admin only (`src/lib/permissions.ts`), same posture as `/ops`: the deck
shows the whole installation, not a member's own slice.

---

## Views

The rail on the left (a horizontal strip on mobile) has seven stops:

| View | What it shows |
|---|---|
| **Home** | KPI strip (agents/skills/crons/sessions), a 30/90-day activity chart, your streak, usage by category, top skills |
| **Skills** | Every skill in `daemon/skills/`, searchable/filterable (shipped vs. custom, category), each card opens the full `SKILL.md` guide + usage stats |
| **Agents** | Your fleet — persona, model, effort, tools, skills, delegation, session counts. Read-only; "Manage in Settings" links to the real editor |
| **Crons** | Every scheduled job, status, schedule, last result. "Manage in Ops" links to the real editor |
| **Map** | The fleet as an org-chart (agents → skills, delegation arrows) — or toggle to Projects mode (projects → tasks) |
| **Projects** | Board projects with a done/open ratio and a link to `/board` |
| **Sessions** | Every conversation the daemon has on disk, with a transcript viewer and a **Resume in Chat** button |
| **Timeline** | A GitHub-style heatmap of the last 90 days — conversations, tasks completed, cron runs |
| **Recall** | Search your whole history by keyword, or ask a plain-language question and let the agent search it for you |

## What the numbers actually mean

- **Invocations** (Skills view) — how many times the daemon saw one of that
  skill's tools called, counted from the Agent SDK's own transcript files
  (`tool_use` blocks). This is a real count of tool calls, not skill
  "activations" — the daemon doesn't have a separate concept of "the skill
  itself" firing, only the tools it grants being used.
- **Sessions** (per agent) — conversations where the daemon's session map
  (`daemon/data/sessions.json`) still remembers which agent ran it. A
  transcript the SDK still has but the map has forgotten shows up with no
  agent attribution — it still counts as a session, just an orphaned one.
- **Streak** — consecutive days (in the daemon's `CRON_TZ`) with at least one
  conversation or completed task. **Cron runs don't count toward a streak** —
  a scheduler that keeps itself alive isn't the same as you doing something.
- **Shipped vs. custom** (Skills) — "shipped" means the skill's folder name
  matches what ships committed in `daemon/skills/` in this repo; anything
  else is "custom" — something this installation added.
- **Resumable** (Sessions) — the daemon's `sessions.json` still maps that
  transcript to a live chat key. If a mapping was pruned or the transcript
  predates it, the session is "view only": you can read it, but Resume has
  nowhere to send you.
- **Daemon offline** — the app tried to reach the daemon and got nothing
  back. Every number that depends on the daemon (skills, agents, crons,
  sessions) is simply absent, not guessed at zero.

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

The header's **Demo** toggle swaps in a deterministic, fully-populated fake
dataset (`src/features/deck/lib/mock.ts`) — every widget, every view, no real
data required. It's there to review the design on a fresh installation with
no history yet, or to see what the deck looks like "full." It's clearly
labeled (a "Demo" chip in the header) and still requires the owner/admin
gate — it's a rendering aid, not a public demo mode.

## Keep it running

See [`scripts/keepalive/README.md`](../scripts/keepalive/README.md) —
`npm run keepalive:register` sets up Windows Task Scheduler so the app and
daemon start on their own after a reboot, production builds only.

## FAQ

**Why don't Recall's search results link to a session in the Sessions view?**
They're built on two different, non-overlapping stores. Recall (Keyword and
Ask) searches Supabase's `conversations` table — the complete run log across
every source (web chat, Telegram, cron). Sessions reads the daemon's own SDK
transcripts, keyed by `sdkSessionId`. Neither store references the other's
key, so a link between them would be fabricated, not real — Recall results
show their own snippet/date/agent/source instead.

**Why does the Timeline only offer All/Conversations/Tasks/Cron-runs, not
per-project or per-agent series?** Those would need new daily-aggregation
queries this epic didn't build yet — the shipped series use only data
`/api/deck/overview` already fetches. Tracked as future work.

**A skill/agent/cron I know exists isn't showing up.** Hit Re-scan first — if
it still doesn't appear, check that the daemon can actually see it (a
`skill.json`/`SKILL.md` pair for skills, a valid `crons.json` entry for
crons) and that the daemon is reachable (`GET /healthz`).

**Does the deck work on a fresh VPS install with no history?** Yes — every
widget has a designed empty state, and everything reads from this
installation's own Supabase project and daemon, not from any shared or
hardcoded source.
