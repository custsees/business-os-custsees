# PRP 13 — Agent fleet config: from gitignored `agents.json` to Supabase

> **Status: ✅ Implemented and merged to `main` (2026-07-22).** Originally
> authored and implemented in a separate Claude Code session
> (`Claude-Session: https://claude.ai/code/session_012GZmvRVtttAGkPQ3HGby57`,
> commits `e695323`/`cf42746`), reviewed and completed in this one. Review
> found one real gap: the old file-backed `registry.update()`'s validation
> of unknown tool ids and invalid `canDelegateTo` targets didn't carry over
> to the new Supabase write path — not a security hole (the daemon's
> tool-allowlist intersection and `delegate.ts`'s runtime check still apply),
> but a typo now saved silently instead of erroring. Fixed with
> `src/lib/agent-fleet-validation.ts` (commit `51cc9a0`), wired into both
> `POST`/`PATCH /api/settings/agents(/:id)`; the tool-allowlist check
> degrades (skips, doesn't block) if the daemon is unreachable, matching this
> PRP's own "Settings stays usable even if the daemon is down" goal.
>
> Fully live-tested against this installation's real Supabase project:
> pushed the pending migration (`npx supabase db push`), recreated the
> real 3-agent fleet (`operator`/`assistant`/`events-scout`, previously only
> in `daemon/agents.json`) via the new create endpoint in dependency order,
> confirmed the daemon's `/agents` picker updated instantly via
> `POST /agents/reload` with no restart, confirmed all three new validation
> rejections (unknown tool id, self-referencing delegate, nonexistent
> delegate target) on both `POST` and `PATCH`, confirmed disabling the
> current default agent is refused and disabling a non-default one instantly
> removes it from the picker. `npm run typecheck`/`build`/`i18n:lint` (app)
> and `npm run typecheck`/`test` (daemon, 37/37) all clean throughout.
>
> One real, separate gap found during live testing, left open (not part of
> this PRP's scope): there's no route to **reactivate** a soft-disabled
> agent — `DELETE` sets `is_active: false` but no `PATCH` field exists to
> set it back. Worked around directly via Supabase for this session's test
> cleanup; a real "restore" affordance is future work.

> Amends a fixed decision from the closed multi-agent epic
> (`PRPs/completed/epics/multi-agent/README.md`: *"Agent definition: declarative
> `daemon/agents.json` (like `crons.json`), zod-validated, hot-reloadable"*).
> That decision was correct for v1 (ship a fleet at all) but the storage
> choice created friction the epic didn't anticipate: `agents.json` is
> git-ignored per-installation config (`docs/MULTI-DEPLOYMENT.md`), **and**
> not bind-mounted in `docker-compose.yml` (only `crons.json` is — see the
> compose file's own comment on why), so any fleet change needs a full
> `docker compose up -d --build` on the box the daemon runs on, not just a
> restart, and can never be delivered by `git push`. This PRP keeps
> everything else the epic built (registry validation, tool-scoping,
> `delegate_to_agent`, per-agent sessions) and replaces only *where the
> fleet's data lives*.

## Goal

Move the agent fleet's source of truth from a daemon-local file to Supabase,
consistent with how every other module in this app already works ("Data
access... anything owner-scoped goes through an API route using
`createServiceClient()`" — `AGENTS.md`; "Daemon talks to Supabase only
through the app's HTTP APIs — never direct Postgres" — `PRPs/README.md`'s
fixed decisions). Concretely, after this PRP:

- An owner/admin can **create, edit, and disable** agents entirely from
  Settings → Agents — no file, no server access, no redeploy.
- A newly created agent appears in the `/chat` agent picker within seconds,
  not after a rebuild.
- Every installation that clones this repo gets the feature — this is
  written to be upstreamed to the origin template, not kept local to one
  fork.
- Zero configured agents still behaves exactly like today: one default
  agent from `AGENT_NAME`/`AGENT_MODEL`/`AGENT_EFFORT`/`AGENT_MD`.

## Why this now (verified ground truth)

| Fact | Location |
|---|---|
| `agents.json` is git-ignored, per-installation config | `daemon/.gitignore:6`, `docs/MULTI-DEPLOYMENT.md` |
| Not bind-mounted — baked in via `COPY . .`, so an edit needs `--build`, unlike `crons.json` (bind-mounted `ro`, restart-only) | `docker-compose.yml` (daemon service comment), `daemon/Dockerfile:17` |
| Registry loads the file **once**, lazily; the only reload path is `registry.update()` after a successful `PUT`, which itself 404s if the file doesn't exist yet | `daemon/src/agent/registry.ts:56-110` |
| Settings → Agents (`AgentsTab.tsx`/`AgentCard.tsx`) can already edit an *existing* agent's name/description/model/effort/tools/skills/delegation/default — but not create or delete one; persona is explicitly read-only in that UI today | `src/features/agents-admin/components/AgentCard.tsx`, i18n key `personaReadOnlyNote` |
| `GET/PUT /api/settings/agents(/:id)` are owner/admin-gated app routes that just forward to the daemon's own file-backed `GET /agents/config` / `PUT /agents/:id` | `src/app/api/settings/agents/route.ts`, `src/app/api/settings/agents/[id]/route.ts`, `daemon/src/http/routes/agents.ts` |
| Role→agent access is a **second**, separately hardcoded config surface that must be hand-edited to match the fleet | `src/lib/agent-access.ts` (`ROLE_AGENT_ACCESS`), consumed by `src/app/api/chat/stream/route.ts:103` and `src/app/api/chat/agents/route.ts:43` |
| The daemon already has a ready-made, retrying, Bearer-authenticated HTTP client for calling back into the app, distinguishing "unreachable" (`status: 0`) from a real HTTP response | `daemon/src/mc/client.ts`'s `mcFetch()`, using `config.MISSION_CONTROL_URL`/`MISSION_CONTROL_TOKEN` |
| A pre-existing, differently-shaped `public.agents` table already exists (Kanban AI-teammate roster, uuid PK) — unrelated, and a past source of bugs when confused with the daemon's fleet (`PRPs/completed/11-brain-cron-ingestion-bug.md`) | `supabase/migrations/00000000000000_base_schema.sql`, `supabase/migrations/20260719000000_agent_access.sql`'s own comment explaining why `chat_sessions.agent_id` is a **text** id, deliberately not an FK to `public.agents` |

## Fixed decisions (agreed with the repo owner, 2026-07-21)

| Decision | Choice |
|---|---|
| New table name | `agent_fleet_config` — never `agents` (collides with the unrelated Kanban table) or `agent_access` (already used by the multi-user-access migration) |
| Primary key | `id text primary key` (e.g. `"operator"`) — **not** a generated uuid. `chat_sessions.agent_id`, cron `agentId`, `canDelegateTo` entries, and `/use <id>` are plain string ids throughout the daemon and app; a uuid PK would need a translation layer everywhere and buys nothing |
| Persona storage | **In the table** (`persona text`), not a file. `systemPromptFile` stays recognized as a legacy override so an installation with existing `daemon/agents/*.md` files isn't forced to migrate immediately, but the UI-authored path (create/edit) writes straight to the column. This is the one field where "keep it a file" would have quietly preserved the exact friction this PRP exists to remove |
| Delete | **Soft only** — `is_active boolean default true`. No hard delete in this PRP. A disabled agent disappears from pickers/delegation-target lists and is refused for new turns, but existing run-bus rows, `delegatedBy` attribution, and cron/`canDelegateTo` references referring to it don't dangle |
| Role→agent visibility | Folded into the same table: `visible_to_roles text[] default '{owner,admin}'`. New agents are owner/admin-only until someone opts members in — safe default, not a silent expansion. `src/lib/agent-access.ts` keeps being the enforcement point (still server-side, still resolved before the daemon ever sees a request, still never trusting a client-supplied `agentId`) — only the **data** it reads changes, from a hardcoded `Record` to this column |
| Boot/outage resilience | Daemon caches the last successfully-fetched fleet to local disk (`DATA_DIR/agents-fleet-cache.json`, same directory the scheduler already persists state to). On boot or refresh: live fetch → on failure, the cache, logged with `log.warn` (not silent) → on no cache, the legacy local `agents.json` if present → on none of the above, today's synthesized single default agent. An **authoritative empty response** (app reachable, zero active rows) is not a failure and does *not* fall through to a stale cache or a legacy file — it means "nothing configured yet," same as today's "no `agents.json`" |
| Propagation | A tiny `POST /agents/reload` on the daemon (Bearer-gated, same as every other daemon route), called by the app immediately after a successful create/update/disable, clears the in-memory registry so the *next* turn re-fetches — near-instant, no waiting. A periodic background refresh (`AGENTS_CONFIG_REFRESH_MS`, default 5 min) is the safety net if that signal is ever missed |

## Data model

```sql
create table public.agent_fleet_config (
  id text primary key,
  name text not null,
  description text,
  persona text not null default '',
  system_prompt_file text,              -- legacy override; null once migrated
  model text,                           -- null falls back to AGENT_MODEL
  effort text,                          -- null falls back to AGENT_EFFORT
  is_default boolean not null default false,
  is_active boolean not null default true,
  tools text[],                         -- null = unrestricted, same semantics as today
  skills text[],
  can_delegate_to text[] not null default '{}',
  visible_to_roles text[] not null default '{owner,admin}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- at most one ACTIVE default (partial unique index on a constant expression —
-- any two rows both matching the predicate collide on the same indexed value)
create unique index agent_fleet_config_one_active_default
  on public.agent_fleet_config ((true))
  where is_default and is_active;

alter table public.agent_fleet_config enable row level security;
-- No policies granted to authenticated/anon: every read/write goes through
-- server-side API routes on the service client, gated by isOwnerOrAdmin() —
-- same posture as every other owner-scoped table in this app. RLS is here as
-- deny-by-default defense in depth, not as the access-control mechanism.
```

"At least one active default" (you can't disable or un-default the last one)
is enforced at the API-route level, not the DB — mirrors how
`registry.update()` already rejects a bare `default: false` today
(`daemon/src/agent/registry.ts:130-131`).

## New / changed surfaces

**App**
- `src/app/api/openclaw/agents-config/route.ts` (new) — `GET`, Bearer
  (`OPENCLAW_GATEWAY_TOKEN`)-gated, the **only** thing the daemon calls to
  load the fleet. Returns active rows only; the daemon never sees
  `visible_to_roles` (that's an app-side authorization concern, not
  something the daemon needs to reason about).
- `src/app/api/settings/agents/route.ts` — `GET` reads
  `agent_fleet_config` directly (service client) instead of forwarding to
  the daemon, merged with capabilities/models/efforts still fetched from the
  daemon (those are runtime/code truths — tool ids, skill bundles — not
  stored data). `POST` (new) inserts a row, then calls the daemon's
  `POST /agents/reload`.
- `src/app/api/settings/agents/[id]/route.ts` — `PATCH` (was `PUT`) updates
  the row directly; `DELETE` (new) sets `is_active = false`. Both call
  `POST /agents/reload` after a successful write.
- `src/lib/agent-access.ts` — `allowedAgentIds`/`resolveAuthorizedAgentId`
  take the fetched fleet (with each row's `visible_to_roles`) instead of the
  hardcoded `ROLE_AGENT_ACCESS` map. Callers
  (`src/app/api/chat/stream/route.ts:103`, `src/app/api/chat/agents/route.ts:43`)
  pass it through.
- `src/features/agents-admin/hooks/useAgentFleet.ts` — add
  `createAgent`/`disableAgent`; `persona` becomes a normal editable string,
  not a read-only-note flag.
- `src/features/agents-admin/components/AgentsTab.tsx` — "+ Nuevo agente" entry point.
- `src/features/agents-admin/components/NewAgentForm.tsx` (new) — the create form.
- `src/features/agents-admin/components/AgentCard.tsx` — persona textarea instead of the read-only note; a disable action.

**Daemon**
- `daemon/src/agent/registry.ts` — `load()` calls `mcFetch('/agents-config')`
  instead of `fs.readFileSync`; implements the fallback chain above; adds a
  `setInterval` refresh at `AGENTS_CONFIG_REFRESH_MS`.
- `daemon/src/agent/registry-core.ts` — schema gains `persona`/`isActive`/
  `visibleToRoles` passthrough (visible_to_roles is carried but never used
  daemon-side — it travels with the row only so the cache file stays a
  faithful mirror); `systemPromptFile` resolution stays for the legacy path.
- `daemon/src/agent/agents-config.ts` — replace `readRawAgentsConfig`/
  `writeAgentsConfig` (raw-file mutation) with `fetchRemoteFleet()` +
  `readCachedFleet()`/`writeCachedFleet()`. No more daemon-side file
  mutation at all — mutations live entirely in the app + Supabase now.
- `daemon/src/http/routes/agents.ts` — remove `PUT /agents/:id`; `GET
  /agents/config` now returns capabilities/models/efforts only (agent rows
  come from the app's own Supabase read); add `POST /agents/reload`
  (Bearer-gated, no body, calls `registry.reload()`).
- `daemon/src/config.ts` — add `AGENTS_CONFIG_REFRESH_MS` (default
  `300_000`). Reuses the existing `MISSION_CONTROL_URL`/`MISSION_CONTROL_TOKEN`
  — no new URL config needed.
- `daemon/agents.example.json` — kept as documentation of the default
  3-agent shape (operator/assistant/events-scout), no longer live-loaded;
  referenced by the migration path below instead of `cp`'d.

**Removed**
- Daemon-side raw-file read/write for agent mutations (`writeAgentsConfig`,
  the file-patch half of `registry.update()`).
- The `docker-compose.yml` non-bind-mount workaround for `agents.json`
  becomes moot for any installation that migrates (nothing to rebuild for
  anymore) — the comment explaining it can go once this ships, though the
  legacy file path stays supported per the migration section below.

## Migration path for existing installations

Nobody is forced to move on this PRP's day one:

1. **Never touched `agents.json`**: unaffected. Zero rows in
   `agent_fleet_config` (a fresh migration starts empty) ⇒ the daemon's
   fallback chain reaches the same synthesized single default agent as
   before.
2. **Already has a real `agents.json`**: keeps working via the legacy
   fallback (live fetch fails/isn't wired up yet on an un-migrated app ⇒
   falls to the local file, unchanged behavior). Moving to the DB is then a
   one-time action: recreate each entry via the new "+ Nuevo agente" form
   (small fleets — the example ships 3), pasting each `systemPromptFile`'s
   content into the persona field. No script is required for the common
   case; a small importer script is a nice-to-have, not a blocker for this
   PRP.
3. **The upstream template itself**: ships the migration + empty table +
   updated docs; `agents.example.json` remains the reference for what a
   first fleet looks like, now created through the UI instead of `cp`'d.

## Acceptance criteria

- Creating an agent via Settings → Agents requires no file edit, no server
  access, and no daemon restart/rebuild; it's usable in `/chat` within the
  refresh signal's latency (near-instant via `POST /agents/reload`, ≤
  `AGENTS_CONFIG_REFRESH_MS` worst case).
- Disabling an agent removes it from the chat picker and from other agents'
  delegation-target lists, without breaking existing run-bus history or
  cron jobs that reference its id.
- A `member` never sees an agent whose `visible_to_roles` excludes
  `member`, enforced server-side exactly as strictly as today's hardcoded map.
- With Supabase/the app unreachable at daemon boot: a previously-fetched
  fleet still loads from cache, with a logged warning; with no cache and no
  legacy `agents.json`, the daemon still boots as a single default agent —
  it never fails to start.
- An installation that has never touched any of this — no `agents.json`,
  no rows in `agent_fleet_config` — behaves byte-for-byte like it does today.
- `daemon/test/registry.test.ts`'s existing assertions about
  `agents.example.json` resolving to 3 valid profiles keep passing against
  an equivalent fixture shaped as fetched rows.

## Verification

```bash
npm run typecheck && npm run build            # app
npm run typecheck -w daemon && npm test -w daemon   # daemon incl. registry.test.ts

# create → visible without restart
curl -X POST -H "Authorization: Bearer $OWNER_TOKEN" -H 'content-type: application/json' \
  -d '{"id":"price-scout","name":"Investigador de Precios","model":"claude-sonnet-5","effort":"medium","persona":"..."}' \
  http://localhost:3000/api/settings/agents
curl -H "Authorization: Bearer $TOK" http://localhost:3099/agents   # price-scout already listed

# outage fallback: stop the app, restart the daemon, confirm it boots from cache
docker compose stop app && docker compose restart daemon
docker compose logs daemon | grep -i "cached fleet"
```

## Non-goals

- Hard delete (v2, if ever needed — soft-disable covers the real use case).
- A visual persona *editor* beyond a plain textarea (syntax highlighting,
  versioned prompt history) — out of scope, the column is just text.
- Multi-tenant isolation — stays single-tenant, same as the epic this amends.
- Migrating `crons.json` to the same model — cron jobs are already
  bind-mounted and restart-only (not rebuild-only), a materially smaller
  version of this problem; not bundled here.
