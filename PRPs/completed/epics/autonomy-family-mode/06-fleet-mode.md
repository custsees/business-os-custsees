# PRP 06 — Fleet mode

> **Status: ✅ IMPLEMENTED (2026-08-04).** Sixth phase of the
> autonomy-family-mode epic (see `README.md` §0.5, §0.6, D1, D7). 3 commits
> on `epic/autonomy-family-mode-prp-06`.
>
> **The carry-over rule held**: the migration adds `mode` with no backfill
> statement, so every existing row (3 agents, all 5 crons) stays `NULL` —
> verified with a standalone simulation of both the agent filter and the
> guard (below), not just by reading the code.
>
> **Shipped — Layer 1 (agents):** `agent_fleet_config.mode` (nullable),
> `GET /api/openclaw/agents-config` filters by active mode with an
> empty-fleet guard (falls back to unfiltered + logs a warning rather than
> collapsing the daemon to its synthesized default), and now also returns
> `autonomyMode` alongside `agents` — layer 2 needs it daemon-side, and this
> avoids a new endpoint or daemon Supabase credentials. Settings' mode-flip
> route triggers `POST /agents/reload` the same way the existing
> agent-mutation routes already do.
>
> **Shipped — Layer 2 (crons):** `cronJobSchema` gains an optional `mode`
> field (same carry-over semantics). `matchesAutonomyMode()` is the pure
> predicate `shouldSchedule()` calls, extracted specifically so it's
> testable without instantiating `Scheduler` (which drags in fs/croner/
> registry) — 5 new unit tests, `npm test -w daemon` 165/165 clean. A
> mode-mismatched job is skipped at `schedule()` time, never deleted or
> rewritten — `crons.json`, pause state, and run history all survive a flip
> untouched. `registry.ts` now tracks `activeAutonomyMode` from every
> successful fleet fetch and exposes `getActiveAutonomyMode()`.
>
> **A real gap found and fixed, not in the original design**: `POST
> /agents/reload` only ever called `registry.reload()` (refetches the fleet
> + the new mode) — nothing told the **scheduler** to re-evaluate its
> already-loaded jobs against that new mode. Without a fix, a flip would sit
> inert for any cron until something unrelated happened to mutate that
> specific job. Added `scheduler.resyncMode()`, called right after
> `registry.reload()` in the reload route: starts/stops `croner` instances
> for jobs whose `shouldSchedule()` outcome changed, touching neither
> `crons.json` nor `cronState.json`. This is what actually makes "flipping
> the mode in Settings triggers `/agents/reload`; the daemon picks up the
> new fleet" (acceptance) true for crons, not just agents.
>
> **Verified**: `npm run typecheck` (app + daemon), `npm run build`,
> `npm run i18n:lint`, `npm run validate:autonomy`, `npm test -w daemon`
> (165/165) all clean. The no-op proof and the empty-fleet guard were both
> verified with a standalone Node simulation of the exact filter logic
> (all-`NULL` rows produce byte-identical output in both modes; a
> mixed-mode set correctly includes/excludes the right rows per mode; every
> row mismatched correctly triggers the guard and falls back to unfiltered;
> zero rows never misfires the guard) — see this PRP's PR body for the
> transcript.
>
> **Family fleet artifacts — deliberately not added.** §"Family fleet
> artifacts" invited authoring household-specific agents/skills once the
> mechanism works; §"Coverage becomes meaningful" warned against weakening
> the evidence bar to make that happen artificially. Manually traced
> `match-skill-coverage.ts`'s actual algorithm (token-overlap fuzzy match,
> ≥2 shared words) against the real skill directory names
> (`listSkillNames()` returns the bare slug, no display-name layer) and
> PRP 03's family skill ids: `local-events-finder` shares 2 tokens
> (`local`, `events`) with the real `local-events-scout` skill and clears
> the bar — **it lands as `planned` today, with zero new fleet code**,
> proving the carry-over payoff is real, not theoretical. `statement-reader`
> vs `statement-ingestion` and `budget-analyst` vs `finance-analyst` each
> share only 1 token and do **not** clear the bar — they read `unfulfilled`
> today. Per this PRP's own instruction ("do not weaken those rules... the
> correct fix is to list its id in the relevant agent's `skills[]` array —
> a real, human-authored link"), closing that gap means an owner editing
> the live fleet, not a code change here — and doing it via a new/duplicate
> skill directory would be exactly the fleet sprawl §"Family fleet
> artifacts" warns against. Left as a follow-up, documented rather than
> silently claimed as solved or paved over with a weakened match rule.
>
> **Not verified live** (same pre-existing gap as PRP 05 and the epic's
> other DB-dependent items): no Supabase project connected in this
> environment, so the literal "flip the mode twice and diff the response"
> and "a cron with `mode: 'family'` is skipped in business mode" checks
> were verified by the standalone simulation and code review above, not
> against a running daemon + live fleet. `docker compose up` on a clean VPS
> has never been run (pre-existing `AGENTS.md` gap, unchanged by this PRP)
> — if that verification happens, do it after this lands, per this PRP's
> own instruction.
>
> **Depends on:** 01, 05. Runs in parallel with 02/03/04.
>
> ⚠️ **The riskiest PRP in the epic.** It can deactivate a working
> installation's entire fleet. Read §"The carry-over rule" before writing code.

## Goal

Make the autonomy mode reach the daemon: agents and crons can declare which
mode they belong to, and flipping the mode activates the right set — **without
disturbing anything that runs today.**

## Inputs

- `daemon/src/agent/registry.ts:80-175` — the fallback chain and refresh loop.
- `src/app/api/openclaw/agents-config/route.ts` — the whole file.
- `supabase/migrations/20260721000000_agent_fleet_config.sql`.
- `daemon/src/scheduler/config.ts`, `daemon/src/scheduler/state.ts`,
  `daemon/src/scheduler/scheduler.ts`.
- `src/app/api/settings/agents/route.ts` — the existing agent mutation surface.
- Epic `README.md` §0.5 (the fleet is DB-driven), §0.6 (the carry-over rule).

## The carry-over rule (D7) — read this first

**The fleet that exists today is family-flavoured, and it must keep running in
both modes.**

Current inventory: 3 agents (`operator`, `assistant`, `events-scout`), 5 crons
(`daily-briefing`, `telegram-daily-briefing`, `local-events-daily`,
`finance-ingest`, `finance-monthly-memory`), 4 skills (`finance-analyst`,
`local-events-scout`, `statement-ingestion`, `autonomy-map`). All of it runs
**today**, under `autonomy.mode = 'business'` (the default).

The obvious-looking implementation is to tag these `family` because that is what
they are about. **That would break the installation**: flipping to business
would deactivate the whole fleet, the daemon would fall through its chain to a
single default agent (`registry.ts:123`), and the crons would stop. Silently,
five minutes later, on the next refresh.

So:

> `mode` is **nullable**. `NULL` means *runs in every mode*.
> The migration backfills **every existing row to `NULL`**.
> Only artifacts authored after this epic may carry a non-null mode.

This matches the repo's established "absent means enabled with defaults" idiom
(`src/lib/modules.ts`, `autonomy_job_state`) rather than inventing a new one,
and it makes the migration a provable no-op for behaviour.

The payoff of carrying them over: because `finance-analyst`,
`local-events-scout` and `statement-ingestion` stay active in family mode, the
family board's Money / Time & Logistics / Records departments have **real
artifacts to link to on day one**. Coverage shows evidenced `live` jobs instead
of an empty catalog. That is the outcome this epic was justified on.

## Design

### Layer 1 — Agents (low cost)

Migration `<ts>_agent_fleet_mode.sql`:

```sql
alter table public.agent_fleet_config
  add column if not exists mode text
  check (mode is null or mode in ('business', 'family'));

comment on column public.agent_fleet_config.mode is
  'Autonomy mode this agent belongs to. NULL = every mode (the default, and
   what every pre-existing agent is backfilled to). See PRPs/…/06-fleet-mode.md';
```

No backfill statement is needed — `add column` without a default leaves every
existing row `NULL`, which is exactly the carry-over rule. Say so in a comment
so nobody "helpfully" adds a backfill later.

`GET /api/openclaw/agents-config` gains mode filtering:

```ts
const { mode } = await getModuleState('autonomy')
const active = (data ?? []).filter(row => row.mode === null || row.mode === mode)
```

Filter **in the route, after the query**, not with a `.or()` clause — the
predicate is the contract and it should be readable. Keep `.eq('is_active', true)`
as-is; `mode` narrows further, it does not replace it.

**Guard against an empty fleet.** `registry.ts:88` already handles zero agents
by synthesizing a default, but a mode filter that accidentally excludes
everything would be a silent, confusing degradation. If the filter yields zero
agents while unfiltered rows exist, log a warning naming the mode and fall back
to the unfiltered set. A misconfigured mode tag should not take the fleet down.

The daemon needs **no change**: it already refetches every
`AGENTS_CONFIG_REFRESH_MS` (300 s) and on `POST /agents/reload`. Trigger a
reload from the Settings mode-flip path so the swap is immediate rather than up
to 5 minutes late — same call the existing agent-mutation path already makes.

### Layer 2 — Crons (medium cost)

Crons are **not** in the database. `daemon/crons.json` is disk state the daemon
owns, read at boot (`scheduler/config.ts:7`) and rewritten by the scheduler when
jobs are created or deleted through its API. The app's `/api/cron/*` routes
proxy to it.

Two constraints that shape the design:

1. **The file is hand-editable** (`scheduler/config.ts:43` says so explicitly).
   Rewriting it wholesale on a mode flip would clobber a human's edits.
2. **Pause state and run history live outside it** (`scheduler/state.ts:13`),
   deliberately, so redeploying `crons.json` does not reset them.

So: add an **optional `mode` field to each cron job's definition**, and have the
scheduler skip scheduling a job whose `mode` is set and does not match the
active autonomy mode. Absent `mode` = runs in every mode (same rule as agents,
same backfill-free migration story — the field simply is not there on existing
jobs).

The daemon needs the active mode. It already calls the app for the fleet; add
the mode to that response (or a small `GET /api/modules`-backed lookup) rather
than giving the daemon its own Supabase credentials for one field.

**Do not** delete or rewrite cron entries on a flip. Skipping at schedule time
is reversible, leaves pause/history intact, and keeps `crons.json` a
human-authored file.

Existing crons carry no `mode` field, so all 5 keep running in both modes —
the carry-over rule, satisfied by omission.

### Layer 3 — Skills (zero cost)

`daemon/skills/<name>/SKILL.md` on disk, loaded per-agent from each agent's
`skills[]` array (`daemon/src/agent/skills.ts`). Which skills load follows from
which agents are active, so mode-scoping agents scopes skills for free.

**No changes.** Both catalogs' skills coexist on disk. Do not add a mode field
to skill manifests — it would be a second, redundant mechanism.

### Family fleet artifacts

Once the plumbing works, author the household-specific additions that the family
catalog's `how_to_run` fields reference (PRP 04). Scope conservatively: this PRP
is about the *mechanism*. Anything genuinely mode-neutral should stay `NULL`
rather than being duplicated per mode.

Before adding a new agent, check whether an existing one with an added skill
does the job — the fleet is 3 agents and there is no reason for it to sprawl.

### Coverage becomes meaningful

`match-skill-coverage.ts` matches canonical skill names/ids against the live
Deck inventory. With the existing family-flavoured fleet carried into family
mode, family skills named per PRP 03 (`statement-reader`, `budget-analyst`,
`local-events-finder`) should match.

Recall the evidence bar from the hardening epic: only an **exact name match**
or an **id in an agent's configured `skills[]`** counts as `deployed`; fuzzy
token overlap downgrades to `planned`, and crons can never reach `deployed`.
Do not weaken those rules to make the family board look better. If a family
skill should read `deployed`, the correct fix is to list its id in the relevant
agent's `skills[]` array — a real, human-authored link.

## Acceptance

- **The no-op proof.** With the migration applied and no `mode` values set:
  `GET /api/openclaw/agents-config` returns the **same 3 agents** in both
  business and family mode; all 5 crons schedule in both. Verify by flipping
  the mode twice and diffing the response. This is the acceptance criterion that
  matters most — everything else is additive.
- Daemon boots cleanly with the new column present and all-`NULL`.
- An agent tagged `mode: 'family'` appears only in family mode; tagged
  `'business'`, only in business; `NULL`, in both.
- A cron with `mode: 'family'` is skipped by the scheduler in business mode and
  scheduled in family mode, **without** its pause state or run history being
  reset by the flip.
- Empty-fleet guard: setting every agent to a non-matching mode logs a warning
  and falls back to the unfiltered set rather than collapsing to the default
  agent.
- Flipping the mode in Settings triggers `/agents/reload`; the daemon picks up
  the new fleet without waiting out `AGENTS_CONFIG_REFRESH_MS`.
- Family coverage shows at least the finance/events skills as `deployed` or
  `planned` — **not** a uniformly empty catalog.
- `npm run typecheck`, `npm run build`, `npm test -w daemon` clean.

## Out of scope

- Coupling the finances module's mode to this (D8).
- A UI for editing an agent's mode — set it in SQL or via the existing
  `/api/settings/agents` surface if it already round-trips unknown columns. A
  Settings control is a follow-up, not this PRP.
- Mode-scoping anything outside agents and crons. Notifications, channels and
  voice stay mode-agnostic.

## Known risk

The `docker compose up` full-stack path has **never been run on a clean VPS**
(`AGENTS.md` known gaps). This PRP changes daemon boot behaviour, so if that
verification ever happens, do it after this lands rather than before — and if it
cannot happen, say so plainly in the status block rather than implying the
deploy path was exercised.
