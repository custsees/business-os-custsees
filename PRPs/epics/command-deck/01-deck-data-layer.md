# PRP-01 — Deck data layer: inventory scanner + APIs

> **Status: DONE (2026-07-25).** Shipped on `deck-01-data-layer` → fork main →
> origin PR #18. Deviations from the draft: transcript endpoint keys by
> `sdkSessionId` (not chatKey — chatKey can be null); transcript location is
> 100% the SDK's (`listSessions`/`getSessionMessages`), filtered to
> `cwd === AGENT_HOME` so a dev machine's own Claude Code sessions never
> pollute the inventory (found live: Bash x915 leaking in). Live-smoked against
> the real daemon: 9 agent sessions, real tool usage, transcript guard 404s
> foreign sessions.

## Goal

Everything the Command Deck shows comes from one well-typed data layer built in
this PRP: a daemon-side **inventory scanner** (skills, crons, sessions, usage
stats from SDK transcripts) plus app-side **`/api/deck/*` routes** that merge
daemon data with Supabase (fleet, conversations, tasks, projects). No UI yet.

## Why

- The daemon is the only process with filesystem access to
  `daemon/skills/*/skill.json` + `SKILL.md`, `crons.json`,
  `daemon/data/cron-state.json`, `daemon/data/sessions.json`, and the Agent SDK
  transcripts. The app can't read these (and must not — Docker separates them).
- Usage stats ("how many times has `finance-analyst` been invoked, when last")
  exist nowhere today as numbers — but they are **derivable** from SDK
  transcript JSONL (`tool_use` blocks name every tool call; the Skill tool
  names every skill invocation) plus `cron-state.json` (`lastRun`,
  `lastStatus` per job) and the `conversations` table (per-turn rows with
  `agent_id`, `usage` jsonb, `started_at`, `status` —
  `supabase/migrations/00000000000000_base_schema.sql:291`).
- The fleet already resolves per-agent `effectiveAllowedTools` in
  `daemon/src/agent/registry.ts` — the deck reuses that resolution instead of
  re-deriving it.

## Fixed decisions

| Topic | Decision |
|---|---|
| Who scans | The **daemon**. New module `daemon/src/deck/inventory.ts`. |
| Transcript location | Resolved at runtime: try `$AGENT_HOME/.claude/projects/**` first (Docker, where HOME is the agent home), then the OS user home `~/.claude/projects/<slug-of-AGENT_HOME>` (host dev — verified: this machine stores them at `C--repos-business-os-pedrod2g-daemon-data-agent-home`, 9 sessions). Optional `DECK_TRANSCRIPTS_DIR` env override. If none found: usage counts are 0 and the payload says `transcriptsAvailable: false` — degrade honestly, never guess. |
| Scan cost | Scan on demand + cache. Full transcript parse is incremental: keep a per-file `{mtime, size, counts}` cache in `DATA_DIR/deck-scan-cache.json`; only re-parse changed files. `POST /deck/scan` forces a full rebuild (the UI's Re-scan button). |
| Auth | Daemon endpoints require the shared bearer (`OPENCLAW_GATEWAY_TOKEN`), same as every other daemon route. App routes require session auth + owner/admin role, and call the daemon server-to-server — the browser never talks to the daemon. |
| Classification | A skill/cron is **shipped** if its name matches the committed examples (`daemon/skills/` contents tracked in git, `crons.example.json` job ids); otherwise **custom** (installation-added). Computed by the scanner, shown as a badge. |
| No new tables | v1 stores nothing new in Supabase; all aggregation is computed. If later views need materialized stats, that's a follow-up migration. |

## Design

### Daemon: `daemon/src/deck/inventory.ts` + routes `daemon/src/http/routes/deck.ts`

- `GET /deck/inventory` →
  ```jsonc
  {
    "scannedAt": "...", "transcriptsAvailable": true,
    "skills": [{ "name", "description", "tools": [], "source": "shipped|custom",
                 "usedByAgents": ["events-scout"], "invocations": 12,
                 "lastInvokedAt": "..." }],
    "crons":  [{ "id", "schedule", "agentId", "paused", "lastRun",
                 "lastStatus", "lastResultPreview" }],
    "sessions": [{ "chatKey", "sdkSessionId", "agentId", "updatedAt",
                   "turns", "firstAt" }],
    "toolUsage": [{ "tool", "count", "lastUsedAt", "byAgent": {...} }]
  }
  ```
  Skills come from `daemon/skills/*/skill.json` (+ `SKILL.md` first paragraph
  as description); `usedByAgents` from the registry's per-agent skill lists;
  invocation counts from transcript `tool_use` blocks (Skill tool → skill
  name; qualified `mcp__business-os__*` → tool name).
- `GET /deck/sessions/:chatKey/transcript` → normalized read-only transcript
  (role, text, tool names — no raw tool payloads) parsed from the SDK JSONL
  for that session. 404 if the transcript file is gone.
- `POST /deck/scan` → drop cache, full re-scan, return fresh inventory.

### App: `src/app/api/deck/*` (all `createServiceClient()` + owner/admin)

- `GET /api/deck/overview` — merges: daemon inventory + Supabase aggregates —
  conversations per day (last 90d), per-agent turn counts, task
  created/completed per day (`tasks.completed_at`, added in
  `supabase/migrations/20260724000000_projects.sql`), open tasks per project.
  Computes **streak** (consecutive days, ending today, with ≥1 conversation
  OR task event, in `CRON_TZ`) and **top skills/tools**.
- `GET /api/deck/sessions` — `conversations` joined with daemon session map
  (agent name via fleet), paginated, filterable by agent/status/date.
- `GET /api/deck/sessions/[runId]/transcript` — proxies the daemon transcript
  endpoint.
- `POST /api/deck/scan` — proxies `POST /deck/scan`.
- Shared response types in `src/features/deck/types/index.ts`, mirrored by the
  daemon in `daemon/src/deck/types.ts` (same shape, hand-kept in sync like the
  existing schedule types).

## Tasks

- [ ] `daemon/src/deck/types.ts` — inventory payload types.
- [ ] `daemon/src/deck/transcripts.ts` — locate transcript dir (3-step
      resolution above), incremental JSONL parser producing per-session +
      per-tool counts; cache file read/write.
- [ ] `daemon/src/deck/inventory.ts` — skills catalog (skill.json + SKILL.md),
      shipped/custom classification, cron catalog (crons.json ⋈ cron-state),
      sessions index (sessions.json ⋈ transcript stats), assembled inventory.
- [ ] `daemon/src/http/routes/deck.ts` — the 3 endpoints, bearer-gated;
      register in `daemon/src/index.ts`.
- [ ] `daemon/test/deck-inventory.test.ts` — fixture skills dir + fixture
      JSONL transcripts → counts, classification, cache invalidation, missing
      transcript dir → `transcriptsAvailable: false`.
- [ ] `src/features/deck/types/index.ts` — app-side types.
- [ ] `src/lib/deck-auth.ts` — `requireDeckUser()` (session + owner/admin),
      modeled on `src/lib/project-auth.ts`.
- [ ] App routes: `src/app/api/deck/{overview,sessions,scan}/route.ts` +
      `sessions/[runId]/transcript/route.ts`.
- [ ] Streak + per-day aggregation helpers in `src/features/deck/lib/stats.ts`
      with unit-testable pure functions.

## Acceptance

- `curl` (bearer) against the running daemon returns real inventory: both
  shipped skills with invocation counts > 0 (this installation has real
  transcript history), all 6 configured crons with their `cron-state`
  last-run/status, and the session index.
- `GET /api/deck/overview` as owner returns merged payload; as `member` → 403.
- Daemon tests green (`npm test -w daemon`), app `npm run typecheck` clean.
- Deleting `deck-scan-cache.json` + `POST /deck/scan` rebuilds identical counts.

## Verification commands

`npm run typecheck && npm run typecheck -w daemon && npm test -w daemon && npm run build`

## Upstream

PR to `custsees/business-os-custsees` — pure framework code; fixtures use
synthetic transcripts, never this installation's real ones.
