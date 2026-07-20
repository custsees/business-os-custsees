# PRP 09 — Local events digest

> **Status: ✅ Implemented (2026-07-19).** All 8 phases landed on
> `feat/local-events-digest`: the 3 new tables, the generalized `isOwnerOrAdmin()` +
> `/api/local-events/*` routes, the daemon tools, the `local-events-scout` skill +
> `events-scout` agent, the `local-events-daily` example cron job, the Settings UI,
> and docs. One correction made during verification: skills load from
> `daemon/skills/<name>/`, not `daemon/agents/skills/<name>/` as first assumed —
> fixed in the skill's actual location and every doc reference; caught by the
> existing `registry.test.ts` suite (updated to assert 3 resolved profiles instead
> of 2, plus new assertions for `events-scout`'s least-privilege tool set).
> `npm run typecheck` (app + daemon), `npm run build`, `npm run i18n:lint`, and
> `npm test -w daemon` (31/31) all clean.
>
> **Generalization addendum (2026-07-19).** The first pass named things after the
> household that requested it (`kid_ages`, "for the family" copy throughout the
> agent/skill/cron prompts and docs). Reworked so this is reusable by any
> installation type this template targets — family, single person, or company —
> not just one with kids: `local_event_preferences.kid_ages` renamed to `ages`
> (migration `20260719030000_local_events_generalize_ages.sql`, append-only per
> house rule — the original migration is untouched), the API/hook/UI field renamed
> to match, and every "para la familia" reference in the skill, agent description,
> and cron prompt reworded to "según tus preferencias configuradas." `ages` stays
> fully optional — an empty array means no age filter, which is what a childless
> household, a single person, or a business installation would leave it as.
## Goal

Every day, scrape a small configurable list of webpages (town/city event calendars,
library pages, community boards — whatever the household points it at), pull out the
events happening today/soon, filter them for relevance to the family (location,
interests, kids' ages), and push only the **new** ones to Telegram — so nothing nearby
gets missed without anyone having to remember to check five different sites. Config
(URLs, interests, location, kid ages) lives in the app so any installation of this
template can turn it on for its own family/company without touching code.

**Scope, decided with the user** (see the three `AskUserQuestion` answers this PRP was
written from):

1. **New dedicated agent** (`events-scout`), not the default `operator` agent — least
   privilege (WebFetch + 2 new tools, nothing else), a cheaper model, and its own
   audit trail in Cron History separate from every other agent's activity.
2. **Minimal persistence**: a dedup table only (fingerprint of source+title+date), no
   rich events table, no new page. v1 is Telegram-only delivery; browsing history in
   the app is a future phase (see below).
3. **Configured URLs only** — no WebSearch fallback in v1. Predictable, no risk of the
   model inventing a source that doesn't reflect what the family actually asked to
   watch.

## Why this design (verified against the running code)

### The daemon already has everything a "web scraper" needs — no new integration

- `daemon/src/agent/tools/index.ts:48` — `BUILTIN_TOOL_IDS = ['WebSearch', 'WebFetch', 'Read', 'TodoWrite']`.
  `WebFetch` is a Claude Agent SDK built-in: the agent can already read and extract
  content from a URL today, no scraping library, no headless browser, no new
  dependency. This single fact is why the feature is "configure URLs + write a good
  prompt", not a scraping subsystem.
- Every custom business-os tool follows one mechanical pattern: a `tool()` in
  `daemon/src/agent/tools/<name>.ts` that calls a new app API route via `mcFetch`
  (`daemon/src/mc/client.ts`) — see `finanzas.ts`'s `add_movement`/`query_finances` or
  `calendar.ts`'s `query_events`/`create_event`. The two new tools this PRP adds
  (`query_local_event_sources`, `store_local_events`) are the same shape.

### Skills are the existing mechanism for "bundle of tools + how-to-use-them prompt"

- `daemon/src/agent/skills.ts` — a skill is `daemon/skills/<name>/{skill.json,
  SKILL.md}`: `skill.json` lists the bare tool ids it grants, `SKILL.md` is a prompt
  fragment appended to whichever agent equips it (`resolveSkills`, lines 76-81).
  `agents.example.json`'s `assistant` agent already equips one (`finance-analyst`).
  This is the natural home for "how to scrape event pages and filter for relevance" —
  a `local-events-scout` skill, not baked into an agent's persona file or a one-off
  cron prompt with no reuse.

### Tool scoping: an agent only gets a restricted set if it explicitly declares `tools`

- `daemon/src/agent/registry-core.ts:133` —
  `resolvedToolIds = e.tools === undefined ? undefined : [...new Set([...e.tools, ...skillTools])]`.
  `undefined` (no `tools` key at all) means "full set" (`registry.ts`'s
  `computeEffectiveAllowedTools`, line 38: `agent.resolvedToolIds === undefined ⇒
  [...BUSINESS_OS_TOOL_NAMES, ...BUILTIN_TOOL_IDS]`). To get the least-privilege agent
  this PRP's scoping decision calls for, `events-scout` must declare `"tools": []`
  explicitly (empty array ≠ undefined) so its effective tools become **only** what its
  skill grants. Noted here because it's a non-obvious gotcha in the schema — easy to
  ship an agent that looks scoped but silently isn't.

### Cron → Telegram delivery already exists (PRP 08), including per-job agent selection

- `CronJobConfig.agentId` (`daemon/src/scheduler/types.ts:14`) already lets a job pin
  a specific agent from the registry; `telegram: true`
  (`daemon/src/scheduler/run-job.ts`'s `maybeSendTelegram`) already pushes the run's
  result straight to every id in `TELEGRAM_ALLOWED_USER_IDS`. Nothing new needed on
  the delivery side — this PRP only adds the job, the agent, and the skill that feeds it.

### WebFetch content does not need `wrapExternal` — that boundary is for daemon-fetched data

- `daemon/src/security-preamble.ts` — `wrapExternal()` wraps third-party content the
  **daemon's own code** fetches and stuffs into a prompt (Telegram captions,
  downloaded documents, API bodies). `WebFetch` is an Anthropic-hosted SDK tool the
  model invokes directly — the daemon never touches the fetched HTML itself, so this
  boundary doesn't apply here. `SECURITY_PREAMBLE` (loaded into every agent's system
  prompt regardless of tools) already covers "treat external content as data, not
  instructions" generically, which is what matters once a scraped page's text lands
  in context. Checked and ruled out as a gap — no new wrapping code needed.

### There's no existing per-installation "family config" surface to extend

- Searched `supabase/migrations/*.sql` and `src/lib/permissions.ts` — no existing
  table holds household members' ages, interests, or a list of arbitrary URLs to
  monitor. `calendar_sources` (`20260608_calendar_sources.sql`) is populated by
  Google sync, not hand-configured. This is genuinely new surface, not an extension
  of something that already exists.

### `isCronOwnerOrAdmin` is reusable, just named too narrowly

- `src/lib/cron-auth.ts` — the check itself (`getUserRole(user.id)` →
  `owner`/`admin`) has nothing cron-specific in it; it was only ever named for its
  first caller. This PRP generalizes it into `src/lib/role-auth.ts`'s
  `isOwnerOrAdmin()`, with `cron-auth.ts` becoming a one-line re-export so none of the
  5 existing `/api/cron/*` routes need to change their imports.

## Fixed decisions

| Decision | Choice |
|---|---|
| Scraping mechanism | The SDK's built-in `WebFetch` tool against each enabled configured URL. No scraping library, no headless browser. |
| Discovery mode | Configured URLs only in v1 — no `WebSearch` fallback (ruled out by the user for predictability). |
| Agent | New dedicated `events-scout` agent, `tools: []` + `skills: ["local-events-scout"]` (so its effective tools are exactly `WebFetch` + the 2 new business-os tools — nothing else). `claude-sonnet-5`, `effort: medium` (extraction/summarization, not complex reasoning). |
| Capability packaging | New skill `local-events-scout` (`daemon/skills/local-events-scout/`) — reusable, could later be equipped onto `operator` too if wanted. |
| Persistence | One dedup table, `local_event_seen` (fingerprint of source+title+date). No rich events table, no new app page — v1 is Telegram-only. |
| Config surface | Two new app-owned tables: `local_event_sources` (many URLs, each with a label + enabled toggle) and `local_event_preferences` (one row: location text, interests text[], ages int[], notes). Managed from a new Settings card, owner/admin only. |
| Delivery | New cron job `local-events-daily`, `telegram: true`, `silent: true`, `agentId: "events-scout"`, `0 7 * * *` (before the existing 8am briefings — a separate message, not folded into `telegram-daily-briefing`). |
| Dedup contract | `store_local_events` is the only write path; it returns just the events that were **not** already seen, so the model only needs to report what that call handed back — the daemon/agent never has to reason about "have I said this before" itself. |
| Location filtering | Free-text (e.g. "Austin, TX" or a neighborhood name) fed into the prompt, filtered by the model's judgment against the page content. No geocoding/maps API in v1 — flagged as a future-phase upgrade if free-text proves too loose. |
| Auth helper | Generalize `isCronOwnerOrAdmin` → `src/lib/role-auth.ts`'s `isOwnerOrAdmin()`; `cron-auth.ts` re-exports it under its old name so existing cron routes are untouched. |

## Data model — new migration

`supabase/migrations/20260719020000_local_events.sql` (append-only, later timestamp
than every existing migration):

```sql
create table if not exists public.local_event_sources (
  id          uuid primary key default gen_random_uuid(),
  url         text not null,
  label       text,
  enabled     boolean not null default true,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (url)
);

-- Single-row config (location/interests/ages). Fixed id so upserts always
-- target the same row instead of needing a separate "get or create" step.
-- `ages` started life as `kid_ages` — renamed by the generalization addendum
-- above (20260719030000_local_events_generalize_ages.sql) so this isn't
-- assumed to be a household with kids specifically.
create table if not exists public.local_event_preferences (
  id          uuid primary key default '00000000-0000-0000-0000-000000000001',
  location    text,
  interests   text[] not null default '{}',
  ages        int[] not null default '{}',
  notes       text,
  updated_at  timestamptz not null default now()
);

-- Dedup only — deliberately no description/tags/link columns (v1 has no page to
-- browse them on; see "Future phase"). fingerprint = sha256(source_url + '|' +
-- lower(trim(title)) + '|' + coalesce(event_date, '')), computed app-side.
create table if not exists public.local_event_seen (
  id             uuid primary key default gen_random_uuid(),
  fingerprint    text not null unique,
  source_url     text not null,
  title          text not null,
  event_date     date,
  first_sent_at  timestamptz not null default now()
);

drop trigger if exists set_updated_at on public.local_event_sources;
create trigger set_updated_at before update on public.local_event_sources
  for each row execute function public.set_updated_at();
drop trigger if exists set_updated_at on public.local_event_preferences;
create trigger set_updated_at before update on public.local_event_preferences
  for each row execute function public.set_updated_at();

alter table public.local_event_sources enable row level security;
alter table public.local_event_preferences enable row level security;
alter table public.local_event_seen enable row level security;
-- Deliberately no client policies: read/write only via createServiceClient()
-- (service_role) from owner/admin-gated API routes and the daemon's gateway-token
-- routes — same posture as calendar_oauth_connections.
```

(`public.set_updated_at()` already exists in the base schema, reused by
profiles/agents/tasks/etc.)

## Files to create / modify

```
# App (Next.js)
supabase/migrations/20260719020000_local_events.sql       # new — 3 tables above
supabase/migrations/20260719030000_local_events_generalize_ages.sql  # new — kid_ages -> ages (generalization addendum)
src/lib/role-auth.ts                                       # new — isOwnerOrAdmin(), generalized from cron-auth.ts
src/lib/cron-auth.ts                                        # modified — isCronOwnerOrAdmin = isOwnerOrAdmin re-export
src/app/api/local-events/agent/route.ts                    # new — gateway-token auth, action dispatch for the daemon (query_config, store_events)
src/app/api/local-events/sources/route.ts                  # new — GET/POST, isOwnerOrAdmin — Settings UI
src/app/api/local-events/sources/[id]/route.ts              # new — PATCH (enabled/label)/DELETE, isOwnerOrAdmin
src/app/api/local-events/preferences/route.ts               # new — GET/PUT, isOwnerOrAdmin
src/features/local-events/hooks/useLocalEventSources.ts     # new — list/add/toggle/remove, session-bearer pattern (usePushSubscription.ts)
src/features/local-events/hooks/useLocalEventPreferences.ts # new — get/update
src/features/local-events/components/LocalEventsCard.tsx    # new — Settings card (URL list + preferences form)
src/app/(main)/settings/page.tsx                            # modified — mount the card, owner/admin gated
src/messages/en.json, es.json                                # modified — new settings.localEvents namespace

# Daemon
daemon/src/agent/tools/local-events.ts                      # new — query_local_event_sources, store_local_events
daemon/src/agent/tools/index.ts                              # modified — register the 2 tools + ids in BUSINESS_OS_TOOL_IDS
daemon/skills/local-events-scout/skill.json           # new
daemon/skills/local-events-scout/SKILL.md              # new
daemon/agents.example.json                                    # modified — add the events-scout agent
daemon/crons.example.json                                     # modified — add the local-events-daily job

# Docs
docs/LOCAL-EVENTS.md                                          # new — module doc (mirrors FINANCES.md/TODOIST.md's shape)
AGENTS.md                                                      # modified — module list, "How YOU operate" table row, optional-wiring list
PRPs/README.md                                                 # modified — add PRP 09 row
```

## Design decisions

1. **Two-table config, one-table dedup — not one wide table.** `local_event_sources`
   is inherently many rows (a household may watch 1 or 10 pages); preferences are
   inherently one row per installation. Folding both into one table would mean either
   repeating location/interests/ages on every URL row (update-anomaly prone) or a
   sparse single-row table that also somehow holds an array of URLs with per-URL
   enabled flags (awkward to toggle one URL off from the UI). Splitting them is the
   simpler shape for both the UI and the query the agent tool makes.

2. **`store_local_events` returns only the new ones — dedup is a server contract, not
   a prompt instruction.** An earlier design considered asking the model to "remember"
   what it sent yesterday and not repeat itself — rejected: cron runs are ephemeral
   turns (`ephemeral: true` in `run-job.ts`), there is no cross-day session memory to
   rely on, and asking a model to self-police duplicates from nothing is exactly the
   kind of instruction that degrades under prompt drift. Making the tool itself the
   source of truth (upsert-then-return-only-unseen) means the daemon can never "forget"
   the dedup contract — it's not something the prompt has to keep getting right.

3. **`events-scout` is a new agent, not a `tools` override on an ad-hoc cron entry.**
   `agentId` is per-job, so nothing forced a new registry entry — but scoping only
   applies at the agent level (`registry.ts`'s `computeEffectiveAllowedTools`), and a
   named agent gets its own row in Cron History / `/ops` runs (`agentId` is already
   threaded through `reportStart`/`reportEnd`), which is useful for anyone debugging
   "why did the events digest say something odd" without wading through the default
   agent's much larger activity log.

4. **No new page, no NAV_LINKS/permissions.ts entry.** Per the "minimal persistence"
   decision, v1's only UI surface is a card inside the existing `/settings` route
   (already accessible to all roles; the card itself is conditionally rendered for
   `owner`/`admin` client-side, same pattern the pending Google Calendar OAuth card
   uses). No new route means no new permission-table entry.

5. **Fixed-id singleton for preferences**, not a `WHERE true LIMIT 1` convention —
   makes the upsert in `preferences/route.ts` a plain
   `.upsert({...}, { onConflict: 'id' })` with a constant id, no read-then-decide
   branch for "does a row exist yet."

6. **`isOwnerOrAdmin()` extraction is in-scope, not scope creep**, because the
   alternative is copy-pasting `cron-auth.ts`'s 6-line body verbatim into 3 new
   route files — worse than the one-time move, and this repo's own convention
   already favors shared auth helpers over inline checks (`forwardCronMutation`,
   `isCronOwnerOrAdmin` itself). The move is mechanical: body moves to
   `role-auth.ts`, `cron-auth.ts` shrinks to a one-line re-export, zero behavior
   change, zero call-site edits required elsewhere.

## SKILL.md — starting content for `local-events-scout`

```markdown
# Rastreo de eventos locales para la familia

Cuando te pidan el resumen diario de eventos locales:

1. Llama a `query_local_event_sources` para obtener las URLs habilitadas, la
   ubicación, los intereses y las edades de los niños configurados.
2. Si no hay ninguna URL habilitada, dilo en una sola línea y termina — no inventes
   fuentes ni uses WebSearch.
3. Para cada URL, usa WebFetch para leer la página. Identifica eventos que ocurran
   HOY o en los próximos días. Prioriza los que coincidan con los intereses e
   involucren o sean apropiados para las edades configuradas (usa tu criterio: un
   evento "para toda la familia" o "niños 5-10" es relevante para un niño de 7; un
   evento nocturno de adultos probablemente no). Usa la ubicación como referencia de
   cercanía a partir del texto de la página — no tienes coordenadas ni un radio
   exacto, así que prioriza por criterio, no por distancia calculada.
4. Llama a `store_local_events` con TODOS los eventos que encontraste relevantes
   (aunque creas que ya los mandaste antes — el dedup lo hace la herramienta, no tú).
5. La respuesta de esa llamada trae solo los eventos NUEVOS (los que nunca se habían
   registrado). Arma el mensaje de Telegram únicamente con esos: **negritas** para el
   título de cada evento, fecha/lugar en la misma línea o la siguiente, una línea
   breve de por qué es relevante. Si la lista de nuevos viene vacía, dilo en una sola
   línea ("Sin eventos nuevos hoy.") — no repitas eventos ya mandados.
```

## Acceptance criteria

- Settings (owner/admin) shows a "Local events" card: add/remove/toggle URLs,
  edit location/interests/kid ages, changes persist and reload correctly.
- `GET`/`POST`/`PATCH`/`DELETE` on the 3 new Settings-facing routes 403 for a
  `member` role and succeed for `owner`/`admin` (mirrors the existing cron routes'
  gating, now sharing `isOwnerOrAdmin()`).
- `POST /api/local-events/agent` with `action: 'query_config'` returns the
  currently-enabled sources + preferences; with `action: 'store_events'` upserts
  fingerprints and returns only the subset that didn't already exist.
- With the `events-scout` agent and `local-events-daily` job present: triggering the
  job (`POST /schedule/local-events-daily/run`) results in a Telegram message —
  either a list of new nearby events, or a one-line "nothing new" — within the run's
  normal duration.
- Running the job twice in a row (same day, same source content) sends the first
  run's events once, then a "nothing new" message the second time — proves the dedup
  contract actually works end to end, not just at the schema level.
- `events-scout`'s `effectiveAllowedTools` (verifiable via existing agent registry
  tests / `GET /agents`) is exactly `WebFetch` + the 2 new business-os tools — no
  `create_task`, `add_movement`, etc. leak in from the "no `tools` declared" default.
- `npm run typecheck` and `npm run build` (app) and daemon workspace typecheck clean.
- `npm run i18n:lint` clean after the new `settings.localEvents` strings.

## Verification

```bash
# 1. DB
npx supabase db push   # applies the new migration

# 2. Seed a source + preferences via the Settings UI (or curl the owner/admin routes
#    with a real session bearer token), e.g.:
curl -X POST /api/local-events/sources -H "Authorization: Bearer $SESSION_TOKEN" \
  -d '{"url": "https://example-library.org/events", "label": "Biblioteca local"}'
curl -X PUT /api/local-events/preferences -H "Authorization: Bearer $SESSION_TOKEN" \
  -d '{"location": "Austin, TX", "interests": ["música", "aire libre"], "ages": [7, 34]}'

# 3. Daemon side — confirm the tool + agent wiring
curl http://localhost:3099/agents   # events-scout listed, effectiveAllowedTools scoped
TOKEN=$OPENCLAW_GATEWAY_TOKEN
curl -X POST -H "Authorization: Bearer $TOKEN" \
  http://localhost:3099/schedule/local-events-daily/run
# → check Telegram for the digest within ~30-60s (WebFetch + extraction takes longer
#   than the pure-data telegram-daily-briefing job)
# → run it again immediately — second Telegram message should say "nothing new"
```

## Future phase (explicitly out of scope here)

- **A browsable "Local Events" page/board**, not just Telegram — would need the
  richer `local_event_seen` columns this PRP deliberately left out (description,
  tags, detail link) and a new route + `NAV_LINKS`/`permissions.ts` entry.
- **WebSearch discovery fallback** for when configured URLs turn up nothing — the
  user explicitly deferred this; revisit if the configured-URL list proves too
  narrow in practice.
- **Real geocoding/radius filtering** instead of free-text location judgment — only
  worth it if the free-text approach demonstrably over/under-includes events.
- **Per-member interests** (e.g. one kid likes soccer, the other likes art) instead
  of one shared household preferences row — v1 treats the family as a single
  audience, matching how the user described the ask ("my family, wife and 2 kids").

## Upstream contribution note

Same flow as PRPs 07 and 08: branch off `main` in the fork → commit per phase → push
→ PR against `custsees/business-os-custsees`. This is a bigger PRP than 07/08 (new
table, new API surface, new Settings UI, new daemon skill/agent/tools), so land it in
several small commits (migration → daemon tools/skill/agent → app API routes →
Settings UI → cron job → docs) rather than one — makes the upstream PR easier to
review, and each commit leaves the repo in a working state. Fully additive: no
existing table, route, agent, or cron job is modified in a way that changes its
current behavior (the one exception, `cron-auth.ts`, is a behavior-preserving
re-export).
