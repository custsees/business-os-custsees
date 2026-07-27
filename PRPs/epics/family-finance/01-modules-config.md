# PRP 01 — Generic per-installation modules config

> **Status: ✅ IMPLEMENTED (2026-07-27).** Part of the family-finance epic
> (see `README.md`). Unblocks PRP 02 (which consumes
> `settings.base_currency`) and PRP 03.
>
> **Verified live** against the real linked Supabase project and a real
> browser session, not just typecheck/build:
> - Migration applied via `npx supabase db push`; table starts **empty**
>   (no seed rows), and RLS proven by inserting a row that the service role
>   reads and the anon key cannot see.
> - Bearer `GET`/`POST /api/finanzas` → **404** with an honest message while
>   disabled, 200 when enabled. Deleting the row entirely also yields 200 —
>   the backward-compatibility guarantee holds.
> - Full UI round trip: toggle off → confirm dialog → row persisted → nav
>   entry gone → `/finanzas` redirected to `/board` → toggle back on →
>   everything restored.
> - Base currency set to USD through the select; the settings **merge**
>   preserved `mode: family` rather than dropping it.
> - Validation: bad currency, bad mode, and unknown module all 400 with
>   actionable messages; unauthenticated write 403.
>
> **Deviations from the plan below**, both deliberate:
> - The section component lives at
>   `src/features/modules-admin/components/ModulesSection.tsx` (a new
>   feature folder) rather than a `src/features/settings/` one — no
>   `settings` feature folder exists in this repo; admin surfaces follow the
>   `agents-admin` / `local-events` pattern instead.
> - Added `isOwnerSession()` and `hasSession()` to `src/lib/role-auth.ts`:
>   the file only had `isOwnerOrAdmin()`, and this PRP needs a strict-owner
>   gate for writes plus an any-role gate for the nav read.
>
> **Known pre-existing behavior noticed during QA (not introduced here):**
> during the profile-loading window `useAuth` reports `role: 'member'`
> (`auth-context.tsx:126` defaults `profile?.role ?? 'member'`), so the
> sidebar briefly renders the member set before settling. The file's own
> comments already document this hazard. It makes module-gated nav entries
> flicker in exactly the same way every other role-gated entry already does.

## Goal

A white-label installation should be able to turn whole surfaces on/off (and
pick a mode where a module has variants) **from Settings, without code or env
changes**. The immediate consumer is finances (`off` / `family` / `business`),
but the mechanism is generic: any module can register itself. This replaces
nothing — role gating (`src/lib/permissions.ts`) stays; module gating is a
second, orthogonal axis ("is this surface part of this installation at all?").

## Verified ground truth

- No feature-flag/module mechanism exists anywhere in the repo (verified by
  grep for `app_config|feature_flag|module.*enabled`).
- Route access is role-only: `ROUTE_PERMISSIONS` in `src/lib/permissions.ts`
  (sync, no DB); nav is `NAV_LINKS` in `src/shared/components/SidebarNav.tsx`.
- Config-table precedent: `local_events_config` (PRP 09) — single-row Supabase
  table, Settings-editable, read server-side via `createServiceClient()`.
- Settings is tabbed (PRP 10): general / workspace / integrations / agents
  (`SettingsTab` union, `src/app/(main)/settings/page.tsx:43`). The
  **workspace** tab is already owner-gated (`tab === 'workspace' && isOwner`,
  same file ~line 391) — no new gate needed to host an owner-only section
  there.

## Design

### Migration — `supabase/migrations/<ts>_installation_modules.sql`

```sql
create table if not exists installation_modules (
  module_id text primary key,           -- 'finances', 'calendar', 'draw', ...
  enabled boolean not null default true,
  mode text,                            -- module-defined variant, e.g. finances: 'family' | 'business'
  settings jsonb not null default '{}', -- module-specific knobs, schema owned by the module
  updated_at timestamptz not null default now()
);
```

RLS: select for authenticated (all roles — the sidebar needs it to hide nav
entries for members too); writes service-role only (API route, owner-gated).
**No seed rows**: an absent row means "enabled, default mode" — existing
installations upgrade with zero behavior change. `mode` semantics are owned by
each module; for `finances` this PRP defines `family` (this epic) and
`business` (reserved: today's generic behavior, future variant — document,
don't build).

### `settings` jsonb — first consumer: `base_currency`

The `settings` column is where a module keeps knobs that aren't
enable/disable. Finances registers exactly one in this epic:

```jsonc
{ "base_currency": "USD" }   // 'MXN' | 'USD' | 'EUR'
```

This is the currency **all aggregates are computed in** — the thing PRP 02
refactors the money math around. Absent ⇒ `'MXN'`, so an existing
installation keeps today's behavior until an owner changes it.

Expose it as `getModuleState('finances').settings.base_currency` and validate
it against the same three-currency set the schema allows. It's per
installation and Settings-editable precisely because the next family to clone
this template may not bank where this one does.

### App-side helper — `src/lib/modules.ts`

```ts
export type ModuleId = 'finances' /* extend as modules opt in */
export interface ModuleState { enabled: boolean; mode: string | null; settings: Record<string, unknown> }
export async function getModuleState(id: ModuleId): Promise<ModuleState>  // service client, 30s in-process cache
export async function requireModule(id: ModuleId): Promise<ModuleState>   // throws 404-shaped error if disabled
```

Follow the cache+invalidate idiom from `src/lib/calendar/config.ts`
(`getConfiguredAccounts` + `invalidateConfiguredAccountsCache`): 30s
in-process cache, explicit invalidation from the settings write route.

### Gating points (finances as first consumer)

| Layer | Change |
|---|---|
| API routes | `/api/finanzas` (and every route PRPs 02–04 add) starts with `await requireModule('finances')` → 404 JSON when disabled. Bearer (daemon) calls get the same 404 — the agent's tools must surface "module disabled" honestly, not hallucinate. |
| Page route | `src/app/(main)/finanzas/page.tsx` becomes/gains a server-side check → `redirect(landingRouteFor(role))` when disabled. |
| Nav | `NAV_LINKS` filtering: a small `GET /api/modules` route (session auth, returns all module states) + a `useModules()` shared hook; SidebarNav hides links whose module is disabled. Loading state defaults to **visible** (avoid nav flicker for the common all-enabled case). |
| Settings | New "Módulos" **section inside the existing `workspace` tab** (decided — see below), listing registered modules with an enable toggle and, for finances, a mode select (`family`/`business`) **and a base-currency select** (MXN/USD/EUR). Writes via `PATCH /api/settings/modules` (owner-gated, zod-validated) which invalidates the cache. Changing base currency re-denominates every aggregate, so the control needs a confirm step (`Modal`, PRP 15) stating that plainly — it is not a display toggle. |

### Where it lives in Settings (decided, not implementer's choice)

A **section under the existing `workspace` tab**, not a fifth top-level tab:

- `workspace` is already owner-only and already means "what this installation
  *is*" (labels, workspace-level config) — module enablement is the same
  question at a coarser grain.
- A short list of toggles doesn't earn a top-level tab; adding a fifth one
  makes the tab row noisier for every user to serve a setting the owner
  touches roughly once per installation.
- No new gating code: the section renders inside the block already guarded by
  `tab === 'workspace' && isOwner`.

Revisit only if the module list grows past ~6 entries or modules start
carrying rich per-module settings (the `settings` jsonb column) that need
real estate — at that point promote it to its own tab, which is a pure move
of the section component.

### What this PRP does NOT do

- No per-role module visibility (roles remain `permissions.ts`'s job).
- No daemon-side registry of modules — the daemon discovers a disabled module
  the honest way: its API calls return 404 and the tool reports that.
- No gating of existing non-finance surfaces (they can adopt later,
  one `requireModule` call each).

## Files

- `supabase/migrations/<ts>_installation_modules.sql` — new.
- `src/lib/modules.ts` — new (helper + cache).
- `src/app/api/modules/route.ts` — new (GET, session).
- `src/app/api/settings/modules/route.ts` — new (PATCH, owner).
- `src/shared/hooks/useModules.ts` — new.
- `src/shared/components/SidebarNav.tsx` — filter by module state.
- `src/app/(main)/finanzas/page.tsx`, `src/app/api/finanzas/route.ts` — gate.
- `src/features/settings/components/ModulesSection.tsx` — new (or alongside
  the existing settings section components; match whatever pattern
  `LocalEventsCard`/`AgentsTab` already use).
- `src/app/(main)/settings/page.tsx` — mount the section inside the existing
  `tab === 'workspace' && isOwner` block. No new tab, no `SettingsTab` union
  change.
- `src/messages/{es,en}.json` — new `settings.modules` namespace.

## Acceptance criteria

- The Módulos section appears under Settings → Workspace for an `owner`, and
  is absent for `admin`/`member` (inherited from the tab's existing gate);
  the tab row still shows exactly four tabs.
- Toggling finances off in Settings: nav entry disappears, `/finanzas`
  redirects, `GET/POST /api/finanzas` return 404 (session AND bearer), all
  within the cache window (≤30s) without restart.
- Toggling back on restores everything, no restart.
- A fresh installation with zero `installation_modules` rows behaves exactly
  like today (module enabled, `family` mode default for finances).
- Mode select persists and is readable via `getModuleState('finances').mode`
  (consumed by PRP 06's mode-aware UI).
- Base currency persists in `settings.base_currency`, rejects values outside
  MXN/USD/EUR, defaults to `'MXN'` when absent, and prompts for confirmation
  before changing (PRP 02 consumes it for all money math).
- `npm run typecheck`, `npm run build`, `npm run i18n:lint` clean.

## Verification

1. `npx supabase db push` applies cleanly on the linked project.
2. Manual: toggle off → check nav/route/API as above; toggle on; flip mode.
3. Bearer check: `curl -H "Authorization: Bearer $OPENCLAW_GATEWAY_TOKEN" /api/finanzas`
   returns 404 while disabled, 200 after re-enable.
