# PRP 29 — Fix concurrent turns losing MCP tool access

> **Status: ✅ Implemented and verified (2026-08-08).** `daemon/src/agent/tools/index.ts`'s
> `businessOsServer` singleton is now `createBusinessOsServer()`, called fresh inside
> `runTurnForAgent` (`engine.ts:178`) on every turn. Verified live: killed the 4 stale
> zombie daemon processes that had accumulated on this dev machine (8/1, 8/5, 8/6, 8/7 —
> see the Future-phase note below on why they never got rejected), booted one clean
> instance, then fired `daily-briefing` + `finance-ingest` (both non-Telegram) concurrently
> via `POST /schedule/:id/run` **three separate times** — every run on both sides returned
> real, tool-backed output (task counts, 30-day flow figures, ingestion queue status), no
> "tool not available" claim on any of the six turns. `npm run typecheck -w daemon` and
> `npm test -w daemon` (165/165) clean both before and after. Not yet verified: an
> **unattended** real same-minute collision (next natural 05:00 or 6-hour mark) — the
> manual reproduction above is a faithful stand-in (same `runJob`/`runTurn` path a real
> croner tick uses) but wasn't literally the scheduler firing itself.
>
> **Found and fixed one more bug along the way, outside this PRP's original scope**: while
> restarting cleanly for verification, `daemon/src/config.ts`'s `DAEMON_ALLOW_MULTIPLE`
> (and `ALLOW_CODING_TOOLS`, `TELEGRAM_VOICE_REPLIES`) used `z.coerce.boolean()`, which
> runs JS's `Boolean(str)` — `true` for **any** non-empty string, including the literal
> `"false"`. So `ALLOW_CODING_TOOLS=false` in `.env` was actually granting agents
> `Bash`/`Edit`/`Write` access, and `DAEMON_ALLOW_MULTIPLE=false` was silently skipping the
> PRP 17 single-instance lock the whole time — which is *why* 4 daemon instances had been
> allowed to pile up unrejected across the past week. Fixed by switching all three to
> Zod v4's `z.stringbool()` (already available at the installed `zod@4.4.3`), which parses
> `"true"/"false"` correctly and errors on anything else instead of guessing. Confirmed
> live: after the fix, a genuine second-instance boot attempt was correctly rejected with
> `otra instancia del daemon ya corre...`, and the surviving instance correctly holds the
> lock file with its own pid.

## Goal

On 2026-08-08, two cron jobs reported that tools they should have had —
`query_tasks`/`query_finances` for the `operator` agent, `query_local_event_sources`
for the `events-scout` agent — "don't exist," even though both agents' Supabase
`agent_fleet_config` rows have granted those tools (unchanged) for over a week. This
PRP fixes the root cause: `daemon/src/agent/tools/index.ts` builds the `business-os`
MCP server **once, at module load**, as a single shared `McpServer` instance, and every
concurrent agent turn — cron or chat — hands that same instance to the SDK. Two turns
starting in the same tick appear to corrupt each other's tool registration. The fix
makes the server construction per-turn instead of a shared singleton; tool scoping
itself (`registry.ts`'s `effectiveAllowedTools`) is correct today and untouched.

## Why (verified against the running code + this installation's real cron history)

### The failures are real, and Supabase config isn't the cause

- `daemon/data/cron-state.json:20-25` — `telegram-daily-briefing` (agent `operator`)
  at `lastRun: "2026-08-08T11:00:26.525Z"`: *"No pude usar `query_tasks` ni
  `query_finances` — esas herramientas no están disponibles en esta sesión (busqué en
  el registro de herramientas y no existen)."*
- `daemon/data/cron-state.json:26-31` — `local-events-daily` (agent `events-scout`) at
  `lastRun: "2026-08-08T12:00:12.616Z"`: *"No hay fuentes de eventos locales
  configuradas en este sistema (la herramienta `query_local_event_sources` no está
  disponible)."*
- A live, read-only query against this installation's `agent_fleet_config` table
  (service-role key) shows `operator.tools = null` (→ the full tool set per
  `registry.ts:39-41`, `updated_at: 2026-07-31`) and `events-scout.tools = []` with
  `skills: ["local-events-scout"]` (→ `query_local_event_sources`/`store_local_events`
  via `daemon/skills/local-events-scout/skill.json:5`, `updated_at: 2026-07-24`).
  Neither row changed in the week before the incident, and both grant exactly the
  tools that were reported missing.

### Root cause: a shared `McpServer` instance handed to concurrent SDK sessions

- `daemon/src/agent/tools/index.ts:29` — `export const businessOsServer =
  createSdkMcpServer({...})` runs **once**, at import time, and is exported as a
  single binding.
- `createSdkMcpServer`'s own type (`node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts:482,1061-1063`)
  returns `McpSdkServerConfigWithInstance = McpSdkServerConfig & { instance: McpServer
  }` — one concrete, stateful `McpServer` object, not a factory or a connection pool.
- `daemon/src/agent/engine.ts:10` imports that single `businessOsServer` binding, and
  `engine.ts:178` passes the **same object reference** into `mcpServers: { 'business-os':
  businessOsServer }` for every call to `query()` (`engine.ts:199`) — every agent turn
  in the whole daemon process shares it.
- `daemon/src/scheduler/scheduler.ts:41-48` (`schedule()`) registers each cron's
  `croner` callback as `() => { ...; void runJob(job) }` — **not awaited**. Two crons
  whose expressions match the same minute fire concurrently in the same process, each
  independently calling `runTurn` → `query()` with that one shared server object.
- The individual tool handlers themselves (`daemon/src/agent/tools/tasks.ts:16-29` etc.)
  are stateless — each is a `tool(...)` closure that does one `mcFetch` HTTP call per
  invocation, with no shared mutable state — so they are safe to reuse across many
  server instances. The problem is specifically the outer `McpServer` wrapper being
  shared across *concurrent* sessions, not the tools it wraps.

### The two failures are the two times a same-minute collision actually happened

- `daemon/crons.json:6` (`daily-briefing`, agent `operator`) and `crons.json:16`
  (`telegram-daily-briefing`, agent `operator`) both use `"schedule": "0 5 * * *"` —
  guaranteed same-tick collision every day. `cron-state.json` shows both completed
  within 5 seconds of each other on 2026-08-08 (`11:00:26.525Z` and `11:00:31.672Z`).
  `daily-briefing` — same agent, same tools, same instant — succeeded and returned
  real task/finance data in the same run.
- `daemon/crons.json:31` (`local-events-daily`, `"0 6 * * *"`) collides with
  `crons.json:46` (`finance-ingest`, `"0 */6 * * *"`, agent `finance`) every 6 hours.
  `cron-state.json` shows both completing within 4 seconds of each other
  (`12:00:12.616Z` and `12:00:16.546Z`) — `finance-ingest` succeeded normally.
- Every observed failure has a same-tick sibling that succeeded; there is no case of a
  tool-loss failure running in isolation. No other explanation fit as cleanly: the
  fleet cache (`daemon/data/agents-fleet-cache.json`) was current, the DB was
  unchanged, and no rate-limit/quota message appears in either failing run.

## Fixed decisions

| # | Question | Decision |
|---|---|---|
| 1 | Fix by serializing cron execution, or by removing the shared server instance? | **Remove the shared instance.** Serializing the scheduler's `runJob` calls would only hide the symptom for cron-vs-cron collisions. The same shared `businessOsServer` is handed to *every* turn, including live chat — a Telegram message arriving while a cron fires, or two people chatting at once, hits the identical race. Fixing the actual shared-state defect covers every collision shape, not just same-minute cron pairs. |
| 2 | Rebuild the whole `createSdkMcpServer(...)` call per turn, or find a way to give one server multiple concurrent connections? | **Rebuild per turn.** The SDK's own type (`instance: McpServer`, singular) doesn't expose a multi-connection API, and the individual tool objects are already stateless closures — reconstructing the wrapper is a cheap, local operation (no network, no re-parsing of Zod schemas beyond what already happens once per process for the tool definitions themselves, which stay module-level). |
| 3 | Also serialize the scheduler as defense-in-depth? | **Not in this PRP.** Tracked as a future phase below — worth doing eventually, but the root-cause fix alone should be sufficient and this PRP should land and get verified on its own first, rather than bundling a second, independent behavior change into the same verification pass. |

## Files to create / modify

| File | Change |
|---|---|
| `daemon/src/agent/tools/index.ts` | Replace the module-level `export const businessOsServer = createSdkMcpServer({...})` with `export function createBusinessOsServer() { return createSdkMcpServer({...}) }`, same `name`/`version`/`tools` array (all module-level tool objects, unchanged). |
| `daemon/src/agent/engine.ts` | `engine.ts:10` — import `createBusinessOsServer` instead of `businessOsServer`. `engine.ts:178` — `mcpServers: { 'business-os': createBusinessOsServer() }`, called fresh inside `runTurnForAgent` for every turn (cron and chat alike). |
| `daemon/src/config.ts` | Side fix found during verification (see status blockquote): `ALLOW_CODING_TOOLS`, `DAEMON_ALLOW_MULTIPLE`, `TELEGRAM_VOICE_REPLIES` switched from `z.coerce.boolean()` to `z.stringbool()` — the former silently coerced the literal string `"false"` to `true`. |

No other file imports `businessOsServer` (verified: only `engine.ts:10/178`; every other `tools/index.ts` consumer — `registry.ts`, `deck/inventory.ts`, `http/routes/agents.ts`, `finance-ingest.test.ts` — imports the tool-id lists/`qualifyToolId`, not the server object).

## Design decisions

- **No change to tool scoping.** `registry.ts`'s `effectiveAllowedTools` computation is
  correct today (confirmed against live Supabase data) and untouched — this PRP is
  purely about the shared server *instance*, not which tools an agent is allowed.
- **No schema/config change.** Pure application-code fix, one file's construction
  pattern plus one call-site update.
- **Per-turn, not pooled.** A small pool of pre-built servers was considered and
  rejected — it reintroduces the same sharing risk under high concurrency (pool
  exhaustion forcing reuse) for no measurable benefit over just building one per turn,
  given the tool objects themselves are already cheap module-level singletons.

## Acceptance criteria

- [x] `businessOsServer` no longer exists as a module-level exported constant;
      `createBusinessOsServer()` is called once per `runTurnForAgent` invocation.
- [ ] Two crons sharing a trigger minute (e.g. `daily-briefing` +
      `telegram-daily-briefing`, or `local-events-daily` + `finance-ingest`) both
      report their normal tool-backed results — no "tool not available" claim from
      either — across several consecutive real firings. **Not yet — needs an
      unattended natural collision; see status blockquote.**
- [x] A manually triggered pair of concurrent turns (see Verification) both succeed
      using their full tool sets, repeated enough times to be confident the race is
      closed, not just not-hit this time. **3/3 clean runs, `daily-briefing` +
      `finance-ingest` fired via `Promise.all`.**
- [x] `npm run typecheck -w daemon` and `npm test -w daemon` clean.
- [x] No behavior change for the non-concurrent case — a single cron or chat turn
      still sees exactly the tools `effectiveAllowedTools` grants it. **The 3
      concurrent test runs also exercised the individual jobs' normal tool-backed
      output shape, unchanged from pre-fix single-job runs.**

## Verification

1. `npm run typecheck -w daemon` and `npm test -w daemon` after the change.
2. With the daemon running against a real installation, use `POST
   /schedule/daily-briefing/run` and `POST /schedule/finance-ingest/run` (Bearer
   `OPENCLAW_GATEWAY_TOKEN`, both non-Telegram jobs so this doesn't send real
   messages) fired back-to-back with no delay, several times in a row. Confirm via
   `GET /schedule` (or `cron-state.json`) that both runs used their tools normally
   each time — before this fix, reproduce the failure first (same two calls) to
   confirm the race is real and not already-fixed by something else.
3. Let the next real same-minute collision (`daily-briefing`/`telegram-daily-briefing`
   at the next 05:00, or `local-events-daily`/`finance-ingest` at the next 6-hour
   mark) fire unattended and confirm both `cron-state.json` entries show normal,
   tool-backed results.
4. Confirm a single, non-colliding cron (any job with no same-minute sibling) still
   behaves identically to before the change — this fix must not alter the
   non-concurrent path at all.

## Future phase (explicitly out of scope here)

- Serializing `scheduler.ts`'s cron execution (a queue/mutex around `runJob`) as
  defense-in-depth for same-tick cron collisions specifically. Worth doing once the
  root-cause fix here is verified in production — it would also bound how many
  concurrent LLM turns (cost) a single scheduler tick can launch, which today has no
  ceiling.
- Auditing whether any *other* daemon-process-wide singleton (outside
  `tools/index.ts`) is shared across concurrent turns the same way — this PRP only
  found and fixed the one that explains the 2026-08-08 incident.
- Cleaning up stale `npm run dev -w daemon` process trees that accumulate on the
  local dev machine across sessions (observed while diagnosing this bug, unrelated to
  it — only the most recently started process actually holds the port/lock).
