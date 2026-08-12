# PRP 01: Composio Backbone — Schema, Server Client, Catalog Read Path

> **Epic:** MCP App Connections (`mcp-app-connections`)
> **Status: ✅ Implemented (2026-08-12).** All 4 phases committed and pushed
> to `feat/composio-backbone`: migration, `src/lib/composio/`, the two
> catalog routes, and Credentials/env/docs. `npm run typecheck`, `npm test`
> (332 passing, 11 new), `npm run i18n:lint`, and `npm run build` all pass.
> **A real, load-bearing correction happened during this PRP**: the design
> below was originally written against `composio.mcp.create()`/`.generate()`
> from external docs. Installing `@composio/core@0.16.0` for real and reading
> its shipped types surfaced that class as deprecated in favor of Sessions —
> corrected in the epic README's "Correction (2026-08-12)" section and in
> this PRP, PRP 03, PRP 04, and PRP 05 before any code was written against
> the wrong surface. What's implemented here (catalog via
> `composio.toolkits.get()`/`.listCategories()`, `composio.authConfigs.*`) was
> unaffected by that correction and is verified against the real SDK, not
> just external docs — see "Verification plan" below for what a live key
> would additionally confirm.
> **Dependencies:** none. This is the epic's foundation; 02–05 all consume it.
> **Branch:** `feat/composio-backbone`, off `main`. Commit by phase
> (migration → `src/lib/composio/` → API routes → Credentials/env/docs), PR to
> `main` when done — see the epic README's "Implementation workflow."

---

## Goal

Stand up everything server-side that the rest of the epic reads from, and
nothing the customer can see yet:

1. A Supabase table for installation-wide connections, plus the singleton row
   that holds this installation's Composio user id.
2. A server-only Composio client, the single place in the codebase allowed to
   know Composio exists.
3. A catalog read route the grid in PRP 02 will render.
4. `COMPOSIO_API_KEY` wired into Credentials, `.env.example`, and the
   multi-deployment custody docs.

**Explicitly not in this PRP:** no UI, no connect flow, no MCP minting. At the
end of this PRP the customer sees exactly what they see today.

## Ground truth

- `supabase/migrations/20260809020000_daemon_custom_actions.sql` — copy its
  shape closely: `id text primary key` with a slug `check` constraint, an
  encrypted-envelope triple with a matching `check` that all three columns are
  null or all three are set, `secret_key_version smallint`, RLS enabled with
  **no client policies** (service-role only), a `set_updated_at` trigger, and a
  `security definer` activation function granted to `service_role` alone.
- `src/lib/custom-actions/crypto.ts` — reuse verbatim. It is already generic
  (`encryptConnectionSecret(plaintext, key, keyVersion)`); it is not
  custom-action-specific despite its folder. Do **not** copy it into
  `src/lib/composio/`; import it.
- `src/lib/supabase/` — `createServiceClient()` is the only client allowed to
  touch these tables (`AGENTS.md`'s data-access convention: anything
  owner-scoped or privileged goes through an API route using the service
  client, never `supabase.from()` in the browser).
- `src/app/api/settings/agents/route.ts` — the `isOwnerOrAdmin()` gating
  pattern every route in this epic follows.
- `src/lib/modules.ts` + `GET /api/modules` — the "a disabled module answers
  **404, not 403**" convention. This epic adds no new module, but its routes
  must answer a missing `COMPOSIO_API_KEY` the same *honest* way: a clean,
  typed "not configured" response, never a 500 stack.
- `.env.example:53-55` — the `CUSTOM_ACTIONS_ENCRYPTION_KEY` block, including
  its inline "never commit, never share between customers" warning. The new
  key gets the same treatment, immediately adjacent.

## Design

### Schema

New migration `supabase/migrations/20260812000000_composio_connections.sql`.

**`public.composio_installation`** — a singleton holding this installation's
Composio user id. It exists because Composio scopes connected accounts by
`userId`, and decision 3 makes that one stable value per installation. It is
generated, not configured, so no one has to invent one at setup time and two
installations sharing a Composio organization can never collide.

```sql
create table if not exists public.composio_installation (
  id boolean primary key default true check (id),   -- singleton guard
  composio_user_id uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now()
);
```

The `id boolean primary key check (id)` trick permits exactly one row. Seed it
in the same migration with `insert ... on conflict do nothing`.

**`public.composio_connections`** — one row per connected toolkit.

| Column | Notes |
|---|---|
| `id text primary key` | The toolkit slug (`gmail`, `notion`), `check (id ~ '^[a-z][a-z0-9_]{0,59}$')`. Decision 3 makes connections installation-wide, so slug-as-PK correctly permits one connection per app. |
| `display_name text not null` | Snapshotted at connect time so the UI can render a disconnected/errored row without a live catalog fetch. |
| `auth_config_id text not null` | Composio's `ac_…`. |
| `connected_account_id text` | Composio's `ca_…`; null until the callback completes. |
| `state text not null default 'pending'` | `check (state in ('pending','connected','failed','expired','revoked'))`. |
| `session_id text` | Composio's tool router session id (`sessions.create()`'s return, PRP 04's ground truth) — replaces the `mcp_config_id` this PRP originally planned before `composio.mcp.*` was found to be deprecated in favor of Sessions. Null until PRP 04. |
| `mcp_url_ciphertext/_iv/_tag text` | AES-GCM envelope, same all-or-nothing `check` as custom actions. |
| `secret_key_version smallint not null default 1` | |
| `allowed_tools text[] not null default '{}'` | The toggles from screenshot 4. |
| `is_active boolean not null default false` | Only an active connection is ever handed to the daemon. |
| `activated_at`, `last_error_code`, `created_by`, `created_at`, `updated_at` | Same conventions as `daemon_custom_actions`. |

Plus: `alter table public.agent_fleet_config add column if not exists
composio_connection_ids text[];` — nullable, **no backfill**, matching how
`custom_action_ids`, `mode`, and `blueprint_ids` were each added. PRP 05
consumes it; adding it here keeps the epic to one migration.

> **Carry the known trap forward.** `agent-blueprint-taxonomy` PRP 03 and the
> `autonomy-family-mode` epic *both* shipped a bug where a new
> `agent_fleet_config` column was added but omitted from the `.select()` list
> that feeds the daemon, so it silently read as null. `daemon/README.md`
> documents this. Whoever adds `composio_connection_ids` must grep every
> `.select(` against `agent_fleet_config` in the same commit. PRP 05's
> verification asserts it.

### `src/lib/composio/` — the only place that knows about Composio

Server-only (`import 'server-only'` at the top of the index, matching how the
repo keeps service-client code out of browser bundles).

| File | Responsibility |
|---|---|
| `client.ts` | Lazily constructs the Composio SDK client from `COMPOSIO_API_KEY`. Exports `isComposioConfigured(): boolean` and a `getComposioClient()` that throws a single opaque `composio_unavailable` — the same discipline `crypto.ts` uses, so a missing key and a bad key are indistinguishable to callers and to logs. |
| `catalog.ts` | `listToolkits()` (wraps `composio.toolkits.list()` + `.listCategories()`) and `listToolkitTools(slug)` (wraps `composio.tools.*` filtered to that toolkit — confirm the exact method against the installed `@composio/core` version; `getRawComposioTools({ toolkits: [slug] })` is the strongest lead from reading the SDK source, not yet call-site-verified), with the short in-process TTL cache from decision 7 (60s is fine; the point is protecting the grid from N fetches, not durability). Never writes to Supabase. Filters Composio's live response against `CURATED_TOOLKITS` (below). |
| `curated.ts` | Decisions 11 + 13's shortlist: an ordered `readonly CuratedToolkit[]` of ~15–25 entries, each `{ slug, mode?: 'business' \| 'family' }`, with a comment saying this is product copy and adding one is a one-line PR. Order is display order — the grid renders it, not an alphabetical sort. **`mode` absent means every mode**, the same carry-over rule `agent_fleet_config.mode` and each cron's `mode` already follow; do not invent a different default here. |
| `auth-configs.ts` | `resolveAuthConfigId(toolkitSlug)`: `composio.authConfigs.list({ toolkit: toolkitSlug, isComposioManaged: true })`, first match wins; if none exists, `composio.authConfigs.create(toolkitSlug, { type: AuthConfigTypes.COMPOSIO_MANAGED })` and use the new id. Called once per toolkit (PRP 03's connect step), result cached on the connection row per decision 10 — never re-resolved on every use. |
| `connections.ts` | Supabase reads/writes for `composio_connections`, plus `getInstallationUserId()` for the singleton. Owns the encrypt/decrypt of the MCP URL **and headers** (PRP 04) so no route handles ciphertext directly. |
| `types.ts` | Browser-safe view types only. **Secret-bearing material must not be representable here** — copy `src/features/custom-actions/types.ts`'s header comment and its discipline exactly. |

Add the Composio SDK as an app dependency (`@composio/core`). Pin it; a bridge
whose API is mid-migration (see the epic's ground truth on `initiate()` →
`link()`) is not something to float on `^`.

### Routes

Both `isOwnerOrAdmin()`-gated (`/capabilities` is already owner/admin per
`src/lib/permissions.ts:22`, but the route must not rely on the page's gate).

- **`GET /api/composio/toolkits`** — the catalog. Returns
  `{ configured: boolean, categories: string[], toolkits: PublicToolkit[] }`
  where `PublicToolkit` is `{ slug, name, description, categories, logoUrl,
  connection: { state, isActive, actionCount } | null }`. The connection field
  is joined from `composio_connections` so PRP 02's grid renders per-app state
  in one fetch rather than N+1.
  With no API key: `200 { configured: false, categories: [], toolkits: [] }` —
  **not** an error. The tab needs to render its honest empty state, and a
  missing optional integration is not a failure condition.
- **`GET /api/composio/toolkits/[slug]/tools`** — that toolkit's individual
  actions, for PRP 04's modal. Returns `{ slug, tools: PublicToolkitTool[] }`
  with `{ name, displayName, description, isMutating }`.

**The shortlist is a server-side gate, not a display filter.** Both routes
reject a slug outside `CURATED_TOOLKITS` with a 404, and PRP 03's connect
route does the same. A curated catalog that anyone can bypass by typing a slug
into the API is a curated catalog in name only.

**The mode filter applies to display, not to existing connections.** Read the
installation's mode the same way the autonomy surfaces do, and filter the
*catalog*. An already-connected app whose toolkit is not in the current mode's
shortlist must keep working and keep rendering — flipping a family
installation to business must never silently deactivate a live connection.
This is precisely the failure the `autonomy-family-mode` epic guarded against
with its "absent means every mode" rule, and it has a matching acceptance
criterion in the epic README.

**Auth config ownership (decision 10).** `auth_config_id` is resolved from
Composio's managed auth config for the toolkit and then **stored on the row**,
never re-derived at use time. That single choice is what lets an installation
later point one toolkit at its own OAuth credentials without a schema change —
which is the whole reason decision 10 was affordable to take. Do not "simplify"
this into a lookup.

`isMutating` is computed here, server-side, and is decision 5's whole
foundation: it decides which toggles default off. Derive it from the tool's
own metadata where Composio provides it, and otherwise from a conservative
verb heuristic over the tool name (`SEND|DELETE|REMOVE|CREATE|UPDATE|PATCH|
ARCHIVE|TRASH|PAY|CHARGE|POST` ⇒ mutating). **Default unknown to mutating,
not to safe** — a tool this heuristic has never seen should cost the customer
one extra click, not an unintended email. Put it in a pure, unit-tested
function (`src/lib/composio/mutating.ts`); it is exactly the kind of logic this
repo's vitest suites exist for.

### Credentials, env, docs

- `.env.example` — `COMPOSIO_API_KEY` immediately after
  `CUSTOM_ACTIONS_ENCRYPTION_KEY`, with the same custody warning and a note
  that an absent key simply disables the MCP catalog.
- `Capabilities → Credentials` — add the key to whatever table
  `CredentialsTab.tsx` renders, so the customer can see it is set without ever
  seeing the value (that tab's existing contract).
- `docs/MULTI-DEPLOYMENT.md` — extend the "Connected Actions isolation"
  section (or add a sibling) covering the Composio key: per-installation,
  never copied between clients, and revoking it disables connections without
  destroying their rows.

## Files to create / modify

| File | Change |
|---|---|
| `supabase/migrations/20260812000000_composio_connections.sql` | **create** — both tables, the `agent_fleet_config` column, RLS, indexes, trigger |
| `src/lib/composio/{client,catalog,curated,auth-configs,connections,types,mutating}.ts` | **create** |
| `src/lib/composio/mutating.test.ts` | **create** — the verb heuristic, including the "unknown ⇒ mutating" case |
| `src/lib/composio/curated.test.ts` | **create** — every slug unique, non-empty, slug-shaped; the gate rejects an uncurated slug |
| `src/app/api/composio/toolkits/route.ts` | **create** |
| `src/app/api/composio/toolkits/[slug]/tools/route.ts` | **create** |
| `package.json` | **modify** — pinned `@composio/core` |
| `.env.example` | **modify** — `COMPOSIO_API_KEY` |
| `src/features/capabilities/components/tabs/CredentialsTab.tsx` | **modify** — surface the new key |
| `docs/MULTI-DEPLOYMENT.md` | **modify** — key custody |

## Verification plan

**Automated**

- `npm run typecheck`, `npm run build`
- `npm test` — `mutating.test.ts` passes, including the unknown-verb default
- `grep -rn "COMPOSIO_API_KEY" src/` returns hits only under
  `src/lib/composio/` and the Credentials tab's key list — never in a
  component, never in a client bundle
- `grep -rn "@composio/core" src/` returns hits only under `src/lib/composio/`
  (decision 1's containment rule 2, mechanically checked)

**Manual / by inspection**

- With `COMPOSIO_API_KEY` unset, `GET /api/composio/toolkits` returns
  `{ configured: false, ... }` with a 200 and no thrown error in the log
- With a real key, the same route returns a non-empty catalog whose categories
  resemble the reference screenshot's chips (Calendar, CRM, Email, Developer
  Tools, Productivity, …), containing **only** curated slugs
- `GET /api/composio/toolkits/<uncurated-slug>/tools` returns 404, not data
- A `member` session gets 403 from both routes

**Cannot verify here:** the live Composio calls (no API key in this
environment) and the migration against a real Supabase project. Per the epic
README, the first real catalog round-trip is the smoke test — if the
response shape differs from `PublicToolkit` above, fix the mapping in
`catalog.ts` and record it in this PRP's status block rather than reshaping
the route contract PRPs 02–04 are written against.

### Implementation notes (2026-08-12)

- **`Toolkits` has no `list()` method** — only overloaded `get()` (`get(slug)`
  → single toolkit, `get(query)` → filtered list) and `listCategories()`.
  The SDK's own "Usage" doc example (`composio.toolkits.list()`) does not
  correspond to a real method on the wrapper class; do not trust that line if
  re-reading Composio's docs later. `catalog.ts`'s `fetchCatalog()` therefore
  fetches each curated slug individually via `get(slug)` (parallelized,
  `Promise.all`), not a single filtered list call — at ~20 curated toolkits
  this is a non-issue, and a slug that 404s (renamed/removed upstream) is
  dropped from the grid rather than failing the whole catalog.
- `composio.tools.getRawComposioTools({ toolkits: [slug] })` — confirmed real
  and used as designed for `listToolkitTools()`.
- `composio.authConfigs.list()` returns `{ items, nextCursor, totalPages }`,
  not a bare array — `resolveAuthConfigId()` reads `.items[0]`.
- `CURATED_TOOLKITS` (`src/lib/composio/curated.ts`) ships with ~20 real
  toolkit slugs guessed from Composio's known catalog (gmail,
  googlecalendar, notion, slack, github, stripe, …) — **not yet confirmed
  against a live `toolkits.get()` call**. A slug that doesn't exist on
  Composio's side will simply be silently dropped by the `catch` in
  `fetchCatalog()` per the point above, so a wrong guess degrades to "one
  fewer card in the grid," not a crash — but the list should be spot-checked
  against a real key before PRP 02's UI work treats it as final.
