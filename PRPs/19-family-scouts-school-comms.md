# PRP 19 — Generic web scouts + school communications scout (first instance)

> **Status: PROPOSED — not started.** Written 2026-07-26 from the owner's ask:
> "an agent that gets all the details from the school's website/platform for one
> of my kids and pushes them to one of my Telegram groups, like the events
> discovery." Needs two owner inputs before implementation (see "Open inputs"),
> but the design is settled.

## Goal

A **reusable "scout" module**: N configurable watchers, each with its own set of
URLs, its own free-text context ("this scout is for kid 1's school — care about
homework, permission slips, schedule changes, teacher announcements"), its own
dedup namespace, and its own Telegram destination (a specific group/topic, via
the per-cron delivery that PRP 14 already shipped). The **school communications
scout** is the first instance; PRP 20's health scout (track B) is the second;
future watchers (sports team page, city notices, a vendor's changelog) are
config, not code.

This deliberately generalizes PRP 09's `events-scout` instead of cloning it per
use case — the clone path would mean a third copy of tables/tools/Settings card
by the time PRP 20 lands.

## Why this is mostly assembly, not new machinery (verified)

- **Scraping**: `WebFetch` is already a builtin
  (`daemon/src/agent/tools/index.ts` — `BUILTIN_TOOL_IDS`). Same as PRP 09: no
  scraping library, no headless browser.
- **Delivery to a specific group/topic**: PRP 14 shipped
  `telegram: {chatId, threadId}` per cron job
  (`daemon/src/scheduler/types.ts` — `telegramTargetSchema`), live-verified
  against a real supergroup. The school scout's job just sets its destination to
  the family/school group. Nothing new on the delivery side.
- **Least-privilege agent**: same registry mechanics as `events-scout` —
  `"tools": []` + a skill that grants exactly what's needed
  (`daemon/src/agent/registry-core.ts` gotcha documented in PRP 09: empty array,
  not absent key).
- **Dedup as a server contract**: PRP 09's `store_local_events`
  return-only-the-new-ones pattern is proven end-to-end; the generic
  `store_scout_items` keeps the identical contract, namespaced per scout.
- **Per-installation config stays out of the template**: scout rows live in
  Supabase (per-installation project), chat ids live in `crons.json`
  (git-ignored) — consistent with `docs/MULTI-DEPLOYMENT.md`.

## Open inputs (owner, before implementation)

1. **The school source**: the exact URL(s) to watch, and — critically — whether
   they are readable without login. `WebFetch` can only read public pages.
   - Public announcements page / public calendar / RSS / public ICS → v1 works
     as specced.
   - Login-gated platform (ClassDojo, Seesaw, Google Classroom, Toddle, etc.) →
     **v1 WebFetch cannot read it.** Fallbacks, in order of preference: an
     export/feed the platform offers (many expose an ICS or email digest), an
     email-forwarding ingestion channel (future phase — the daemon has no email
     intake today), or a parent who screenshots into the Telegram group where
     the bot could summarize (also future — inbound group listening was
     explicitly excluded by PRP 14). If the platform is login-gated, this PRP
     still lands the generic scout module; the school instance waits on one of
     those fallbacks.
2. **The Telegram destination**: chat id (and topic id, if a forum topic) of the
   group that should receive the digest.

## Fixed decisions

| Decision | Choice |
|---|---|
| Shape | Generic module (`scouts`), not a per-use-case clone. PRP 09's `local-events` stays untouched (already shipped); migrating it onto the generic module is a future phase, not this PRP. |
| Agent | One shared `scout` agent (`tools: []`, `skills: ["web-scout"]`, `claude-sonnet-5`, `effort: medium`). Per-kid/per-topic separation comes from scout ids + per-job prompts + per-job Telegram destinations, not from N agents. |
| Skill | `daemon/skills/web-scout/` — how to read sources, filter against the scout's context, call the dedup tool, format the Telegram digest. |
| Tools | Two generic daemon tools: `query_scout_config` (scoutId → enabled sources + context) and `store_scout_items` (scoutId + items → only-the-new-ones). Same `mcFetch` → app-API pattern as every business-os tool. |
| Config surface | Settings card "Scouts" (owner/admin): create/edit scouts (id, title, context, enabled), manage each scout's URL list. Reuses `isOwnerOrAdmin()` from `src/lib/role-auth.ts` (PRP 09). |
| Delivery | One cron job per scout instance in `crons.json`, `agentId: "scout"`, `telegram: {chatId, threadId?}` per PRP 14, `silent: true`. School instance: daily on school-day mornings (e.g. `0 7 * * 1-5`). |
| Persistence | Dedup-only (`scout_seen`), same minimal posture as PRP 09 — no browse page in v1. |

## Data model — new migration

`supabase/migrations/<timestamp>_scouts.sql` (append-only):

```sql
create table if not exists public.scouts (
  id          text primary key,          -- slug, e.g. 'school-kid1'
  title       text not null,
  context     text,                      -- free-form: who it's for, what matters, language
  enabled     boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.scout_sources (
  id          uuid primary key default gen_random_uuid(),
  scout_id    text not null references public.scouts(id) on delete cascade,
  url         text not null,
  label       text,
  enabled     boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (scout_id, url)
);

-- Dedup only. fingerprint = sha256(source_url + '|' + lower(trim(title)) + '|'
-- + coalesce(item_date, '')), computed app-side — same recipe as local_event_seen.
create table if not exists public.scout_seen (
  id             uuid primary key default gen_random_uuid(),
  scout_id       text not null references public.scouts(id) on delete cascade,
  fingerprint    text not null,
  source_url     text not null,
  title          text not null,
  item_date      date,
  first_sent_at  timestamptz not null default now(),
  unique (scout_id, fingerprint)
);

-- set_updated_at triggers on scouts + scout_sources (public.set_updated_at() exists).
-- RLS enabled on all three, no client policies — service-role only, same posture
-- as local_event_* and calendar_oauth_connections.
```

## Files to create / modify

```
# App
supabase/migrations/<ts>_scouts.sql                    # new — 3 tables
src/app/api/scouts/agent/route.ts                      # new — gateway token; query_config / store_items
src/app/api/scouts/route.ts                            # new — GET/POST scouts, isOwnerOrAdmin
src/app/api/scouts/[id]/route.ts                       # new — PATCH/DELETE scout
src/app/api/scouts/[id]/sources/route.ts               # new — GET/POST sources
src/app/api/scouts/[id]/sources/[sourceId]/route.ts    # new — PATCH/DELETE source
src/features/scouts/hooks/useScouts.ts                 # new — session-bearer pattern
src/features/scouts/components/ScoutsCard.tsx          # new — Settings card
src/app/(main)/settings/page.tsx                       # modified — mount card (owner/admin)
src/messages/en.json, es.json                          # modified — settings.scouts namespace

# Daemon
daemon/src/agent/tools/scouts.ts                       # new — the 2 tools
daemon/src/agent/tools/index.ts                        # modified — register + BUSINESS_OS_TOOL_IDS
daemon/skills/web-scout/skill.json                     # new
daemon/skills/web-scout/SKILL.md                       # new
daemon/agents.example.json                             # modified — scout agent
daemon/crons.example.json                              # modified — example school-comms job (placeholder chatId)

# Docs
docs/SCOUTS.md                                         # new — module doc
AGENTS.md                                              # modified — operate-table row + optional wiring
PRPs/README.md                                         # modified — this row
```

## SKILL.md sketch (`web-scout`)

Same skeleton as `local-events-scout`, parameterized: the cron prompt names the
scout id; the skill says (1) `query_scout_config` with that id, (2) if no enabled
sources, one line and stop — never invent sources or use WebSearch, (3) WebFetch
each source, extract items relevant per the scout's `context` (announcements,
dates, deadlines, changes — the context text decides what matters), (4)
`store_scout_items` with everything found (the tool dedups, not you), (5) build
the Telegram message from only the returned new items — bold title, date, one
relevance line, and **surface actionable deadlines first** (permission slip due
Friday beats a generic newsletter blurb). Empty → one line "Sin novedades hoy."

## Acceptance criteria

- Settings: create a scout, add/toggle/remove its URLs, edit context; `member`
  role gets 403 on all scout routes.
- `POST /api/scouts/agent` `query_config` returns enabled sources + context for
  the named scout; `store_items` returns only unseen items, namespaced —
  identical fingerprints under two different scout ids do NOT collide.
- With a real public source configured: `POST /schedule/<job>/run` twice → first
  run delivers the digest **to the configured group/topic (no DMs)**, second run
  says "nothing new". (Same double-run proof as PRP 09, plus PRP 14's
  no-broadcast assertion.)
- `scout` agent's `effectiveAllowedTools` is exactly `WebFetch` + the 2 new
  tools.
- typecheck (app+daemon), build, i18n:lint, daemon tests clean; registry tests
  updated for the new agent/skill.

## Future phase (out of scope)

- Migrating `local-events` onto the generic scout module.
- Email-forwarding ingestion for login-gated school platforms.
- A browsable per-scout history page (would need richer `scout_seen` columns).
- Inbound group listening ("summarize what the teacher posted here") — PRP 14
  explicitly excluded the bot conversing in groups; revisit deliberately if
  wanted.
