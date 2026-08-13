# PRP 06: Operational Hardening — Run Log, Health Checks, Rate Limits

> **Epic:** MCP App Connections (`mcp-app-connections`)
> **Status:** SUPERSEDED (2026-08-13). Do not implement this PRP.
> **Superseded by:** `PRPs/epics/dapta-mcp-integration/05-operations-and-live-verification.md`,
> which is provider-neutral (covers Composio and Dapta both, over the generic
> `mcp_connections` table PRP 01 of that epic introduces) and was scoped after
> PRPs 01-05 of this epic actually shipped and the operational shape of a real
> connection was known. Implementing this PRP instead would build a
> Composio-only run log/rate-limit/health-check path the Dapta epic would then
> have to either duplicate or unwind. See `dapta-mcp-integration/README.md`
> decision 20.
> **Dependencies:** PRP 05 (agents actually call remote tools, so there is
> something to log, monitor, and limit).
> **Branch:** `feat/composio-operational-hardening`, off `main` after 05
> merges. Commit by phase (run-log migration → daemon logging + rate limit →
> health cron → notification/UI surfacing → docs), PR to `main`.

---

## Goal

Everything that keeps a live connection honest once it is out of the
developer's hands, in one PRP because all three items share the same run log:

1. **A run log** — every remote tool call recorded as metadata.
2. **A hard per-connection rate limit** (decision 16) so a looping agent or a
   misconfigured cron cannot burn the customer's Composio quota.
3. **A daily health check** (decision 15) so a revoked token surfaces as a
   notification instead of an automation that quietly stopped working weeks
   ago.

## Ground truth

- `public.daemon_custom_action_runs`
  (`supabase/migrations/20260809020000_daemon_custom_actions.sql:52-81`) — the
  run-log table to mirror. Note its discipline: **metadata only**, no request
  or response bodies, with `check` constraints tying `source` to a legal
  `actor_kind` (`test`/`setup_test`, `agent`/`user`, `agent`/`channel`,
  `cron`/`system`) and a final-state check that `ok` is null iff `status` is
  `pending`. Copy the shape; drop the `test` source (connections have no
  equivalent of an Action's setup test).
- `src/lib/rate-limit.ts` — the existing limiter. Reuse it; do not write a
  second one.
- `daemon/src/scheduler/scheduler.ts` — `create()`/`update()`/`remove()` mutate
  in-memory `Cron` instances and persist to `crons.json`, no restart. The
  health check is an ordinary cron job.
- `POST /api/notifications/send` — the existing push path (`AGENTS.md`'s
  operator table). Nothing new is needed to reach the owner's devices.
- `daemon/src/deck/inventory.ts:171` — already correlates tool usage by
  qualified name (`mcp__business-os__<id>`). Remote names correlate for free,
  which is why Deck surfacing costs almost nothing here.
- **The known trap:** `AGENTS.md`'s own known-gaps list records that crons
  sharing a trigger minute intermittently lose MCP tool access, suspected to
  be a shared-singleton race. Pick a trigger minute for the health cron that
  does not collide with the existing jobs in `crons.json`, and do not
  introduce a module-level singleton for the limiter's state.

## Design

### Run log

New `public.composio_connection_runs`, mirroring `daemon_custom_action_runs`:
`invocation_id` (unique), `connection_id` (FK, `on delete cascade`),
`tool_name`, `source` (`agent` | `cron`), `actor_kind`, `actor_user_id` /
`actor_channel`, `status`, `ok`, `duration_ms`, `error_code`, `created_at`.

**Metadata only.** No arguments, no response bodies — an email's recipient and
subject are exactly the kind of thing a run log must not accumulate, and the
custom-actions table already established that boundary.

Written daemon-side, since that is where the call happens. Index on
`(connection_id, created_at desc)` and `(connection_id, source, created_at
desc)`, matching the existing table's two indexes.

### Rate limit (decision 16)

A hard cap per connection per rolling hour, enforced **in the daemon before
the call**, using `src/lib/rate-limit.ts`'s algorithm (extract it to a shared
location if it is app-only today — do not fork it).

- Default: a generous ceiling that a real workload will not touch, read from
  `COMPOSIO_RATE_LIMIT_PER_HOUR` with a sane built-in default. Start high; the
  point is catching a runaway loop, not policing normal use.
- Scope: per connection, not per agent — quota is billed per connection and a
  loop across three agents is the same runaway.

> **The refusal must be legible to the agent.** This is the specific risk the
> owner accepted in choosing a hard limit over visibility-first: a legitimate
> bulk task hits the ceiling and the agent reports something confusing. So the
> denial returns a message naming the limit, the connection, and when it
> resets — the same treatment PRP 05 gives the cron denial — and the agent is
> expected to relay that, not to retry in a loop or claim success. A limit that
> produces "an error occurred" is worse than no limit, because the customer
> cannot tell it from a broken integration.

Surface the current hour's usage against the ceiling in PRP 04's modal, so
hitting it is diagnosable from the UI without reading a log.

### Health check (decision 15)

A daily cron (`composio-connection-health`) that, for each **active**
connection:

1. Makes a cheap read call — a list/get action already in `allowed_tools`, so
   the check exercises the same credential path the agents use. Do **not**
   invent a probe that succeeds when real calls would fail.
2. On failure classified as auth (`401`/`403`/revoked): set `state` to
   `expired` or `revoked`, `is_active = false`, record `last_error_code`, and
   `POST /api/notifications/send` naming the app and what stopped working.
3. On a transient failure (timeout, `5xx`, `429`): **record and move on.** Do
   not deactivate. One bad night must not disconnect a working integration —
   require consecutive failures before flipping state.

Health-check calls are exempt from the rate limit (they are the thing that
detects the problem) but are logged with `source: 'cron'` like everything
else.

Register it in `daemon/crons.json` — and unlike the family-finance epic's
calendar-sync cron, which `AGENTS.md` records as **shipping unregistered**,
this one is registered as part of this PRP. That precedent is the reason this
sentence exists.

### Surfacing

- `AppCard` gains a warning state driven by `last_error_code` (PRP 02 already
  defined `failed`/`expired`/`revoked` card states for exactly this).
- Deck's usage view gains remote tool calls alongside internal ones.

## Files to create / modify

| File | Change |
|---|---|
| `supabase/migrations/20260812030000_composio_connection_runs.sql` | **create** — run log, indexes, RLS (service-role only) |
| `daemon/src/agent/composio-runs.ts` | **create** — run logging + limiter check |
| `daemon/src/agent/engine.ts` or the `canUseTool` seam | **modify** — enforce the limit before the call, with a legible denial |
| `daemon/src/crons/composio-health.ts` + `daemon/crons.json` | **create / modify** — the daily job, registered |
| `src/app/api/composio/connections/[slug]/health/route.ts` | **create** — the app-side state write the cron calls |
| `src/lib/rate-limit.ts` | **modify** — share with the daemon if currently app-only |
| `src/features/mcp-connections/components/{AppCard,AppActionsModal}.tsx` | **modify** — warning state, usage-vs-ceiling |
| `src/features/deck/**` | **modify** — remote calls in usage |
| `.env.example`, `daemon/.env.example`, `docs/CAPABILITIES.md`, `AGENTS.md` | **modify** |

## Verification plan

**Automated**

- `npm run typecheck` (app + daemon), `npm test`, `npm test -w daemon`,
  `npm run build`, `npm run i18n:lint`
- A test drives the limiter past its ceiling and asserts the refusal **names
  the connection and the reset time** — the decision-16 risk, tested rather
  than hoped for
- A test asserts a transient failure does **not** deactivate a connection and
  that consecutive auth failures do
- `grep -rn "body\|payload\|arguments" ` over the run-log writer returns
  nothing that persists call content

**Manual / by inspection**

- A revoked connection produces a real notification and a warning card by the
  next morning
- The health cron's trigger minute does not collide with existing jobs in
  `crons.json`
- Deck's usage view shows remote calls attributed to the right agent

**Cannot verify here:** the live health round-trip and a real revocation (no
Composio key, no Supabase). The limiter and the failure-classification logic
are pure functions and are genuinely unit-testable — do that rather than
deferring both to a live session.
