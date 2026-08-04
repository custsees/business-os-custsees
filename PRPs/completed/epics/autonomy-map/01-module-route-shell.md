# PRP 01 — Module, route & rail shell

> **Status: ✅ IMPLEMENTED (2026-08-01), merged to `main` via PR #23.** First
> phase of the autonomy-map epic (see `README.md`). Unblocks every other PRP —
> nothing renders without the route, and nothing is safe to ship without the
> default-off module gate.
>
> **Verified live** against the real linked Supabase project: with zero
> `installation_modules` rows the installation is byte-for-byte unchanged (no
> nav entry, `/autonomia` redirects); toggling the module on/off through a
> live DB round-trip (upsert → verify → delete) behaved exactly as designed.
> Full signed-in browser click-through (Settings toggle → nav appears/
> disappears → per-role access) was **not** completed in the implementing
> sandbox — no login credentials were available and Chrome cookie import
> failed on a Windows DPAPI error. Worth a few minutes before this is fully
> trusted, though the risk is low: the logic is a straightforward gate reused
> unchanged from the already-proven `finances` module pattern.
>
> **Depends on:** nothing. **Blocks:** 02, 04, 05, 06, 07, 08.

## Goal

Stand up an **empty but honest** surface: a new `autonomy` module that is
**off by default** (so this family installation and every fresh clone are
unchanged), a `/autonomia` route that only exists when the module is on,
readable by every role and writable by owner/admin, rail-navigated like
`/deck` and `/finanzas`, with its i18n namespace in place. No catalog, no
data, no board — the views render an explicit "no data yet" state that PRP 02
and 05 fill in.

This phase is deliberately small and deliberately first: it is the only phase
that touches shared files (`permissions.ts`, `SidebarNav.tsx`, `modules.ts`),
and getting the default-off gate wrong is the one mistake that would change
behaviour for an installation that never asked for this feature.

## Verified ground truth

- **No schema change is needed for default-off.** `src/lib/modules.ts` keys
  `DEFAULTS` per module (`Record<ModuleId, Omit<ModuleState,'moduleId'>>`,
  line 36). The migration comment "absent row means enabled" (line 8-9 of
  `20260727000000_installation_modules.sql`) describes *finances'* default, not
  the table's semantics. A new entry with `enabled: false` is sufficient and
  changes nothing for finances.
- `requireModule(id)` (`modules.ts:105`) already throws `ModuleDisabledError`,
  which route handlers translate to **404, not 403** — the house rule.
- `useModules()` + the optional `module` key on `NAV_LINKS`
  (`SidebarNav.tsx:38-51, 129`) already hide a nav entry per installation. The
  hook is **optimistic-visible while loading** — cosmetic only, the real gate
  is server-side.
- `ROUTE_PERMISSIONS` (`src/lib/permissions.ts:3`) defaults **unknown routes to
  owner-only** (`return false` at line 51 after the prefix loop). An
  unregistered `/autonomia` is invisible to admin and member, so registration
  is mandatory, not optional.
- `ModulesSection.tsx` maps over whatever `useInstallationModules()` returns —
  a second module appears in Settings with **zero** component changes, but its
  mode select is gated on `mod.moduleId === 'finances'` (line 102). That single
  condition must be generalized.
- `src/lib/role-auth.ts` exports exactly three helpers: `isOwnerOrAdmin()`,
  `isOwnerSession()`, `hasSession()`. The read/write split this epic needs is
  `hasSession()` for GET and `isOwnerOrAdmin()` for writes — both exist.
- Rail pattern to copy: `src/features/deck/components/DeckShell.tsx` +
  `src/features/deck/hooks/useDeckParams.ts` (`?view=` param, no drawer state,
  horizontal strip on mobile / vertical rail on desktop).

## Design

### Module registration — `src/lib/modules.ts`

```ts
export type ModuleId = 'finances' | 'autonomy'

export const AUTONOMY_MODES = ['business', 'family'] as const
export type AutonomyMode = (typeof AUTONOMY_MODES)[number]

const DEFAULTS: Record<ModuleId, Omit<ModuleState, 'moduleId'>> = {
  finances: { enabled: true,  mode: 'family',   settings: {} },
  // OFF by default: this is a business module. A family installation, and
  // every fresh clone, must be byte-for-byte unaffected until an owner opts in.
  autonomy: { enabled: false, mode: 'business', settings: {} },
}

export function isAutonomyMode(v: unknown): v is AutonomyMode
```

`family` mode is **reserved, not built** — same posture finances took with
`business`. Documented sketch: the same board with household departments
(Hogar · Escuela · Salud · Dinero · Logística) over the same three autonomy
levels. Selecting it in Settings while unbuilt must show a clear "not
available yet" rather than an empty board.

Update `ModulesSection.tsx`'s mode select from `mod.moduleId === 'finances'`
to a per-module descriptor (e.g. a `MODULE_MODES: Partial<Record<ModuleId,
readonly string[]>>` map in `modules.ts`) so the component stops knowing module
names. Finances' rendering must be pixel-identical after the change.

`PATCH /api/settings/modules` already validates `mode` per module — extend its
zod schema to accept `autonomy` + `AUTONOMY_MODES`, keeping the existing
`settings` **merge** behaviour (a partial PATCH must not drop keys).

### Route gate — `src/lib/permissions.ts`

```ts
'/autonomia': ['owner', 'admin', 'member'],
```

Read access for everyone; **write access is not a route concern**. Every
mutating `/api/autonomy/*` route (PRP 04+) gates on `isOwnerOrAdmin()`. The UI
derives its read-only mode from `useAuth().role`, but that is cosmetic — the
server is the gate.

Add `/autonomia` to `NAV_LINKS` with `module: 'autonomy'`, after `/board` and
before `/draw3` (it is a working surface, not bottom-block config). Icon:
`GitBranch` or `Network` from lucide — whichever is unused; verify against the
existing import list.

### Page route — `src/app/(main)/autonomia/page.tsx`

Server component, thin wrapper, in this order:

1. `getModuleState('autonomy')` → if `!enabled`, `redirect(landingRouteFor(role))`.
   Same shape as `/finanzas` (family-finance PRP 01).
2. If `mode === 'family'`, render the "reserved mode" notice, not the board.
3. Otherwise render `<AutonomyShell />` from `src/features/autonomy/components/`.

### Rail shell — `src/features/autonomy/components/AutonomyShell.tsx`

Copy the `DeckShell` pattern (see the epic README's "Deliberate non-goals" for
why this is a copy and not an extraction). Views on `?view=`:

| view | Ships in | Purpose |
|---|---|---|
| `board` *(default)* | PRP 05 | The CHART matrix |
| `coverage` | PRP 04/06 | Progress counter, status breakdown, unlinked jobs |
| `skills` | PRP 06 | The 78 catalog skills and which of ours implement them |

Ship all three rail entries now with honest empty states ("aún no hay
catálogo" / "not built yet"), so the IA is settled before content arrives and
PRP 05 doesn't have to restructure. `useAutonomyParams()` mirrors
`useDeckParams` — view + `?dept=` + `?job=` (the deep-link contract reference
§5.3 requires; the params exist from day one even though only `view` does
anything yet).

### i18n

New `autonomy` namespace in `src/messages/{es,en}.json` (nav label, rail
labels, empty states, the reserved-mode notice), plus
`settings.modules.names.autonomy` / `descriptions.autonomy` /
`modes.business` / `modes.family`. **Do not** add this surface to the
allowlist in `scripts/i18n-lint.mjs` — it ships fully translated from the
first commit.

### What this PRP does NOT do

- No catalog, no Supabase table, no API routes beyond the module toggle.
- No board rendering.
- No daemon-side awareness (the daemon learns the module exists the honest
  way in PRP 07: its calls 404 while disabled).

## Files

- `src/lib/modules.ts` — `ModuleId` union, `autonomy` default-off entry,
  `AUTONOMY_MODES`, `MODULE_MODES` map, `isAutonomyMode`.
- `src/features/modules-admin/components/ModulesSection.tsx` — de-hardcode the
  mode select.
- `src/app/api/settings/modules/route.ts` — accept `autonomy` + its modes.
- `src/lib/permissions.ts` — register `/autonomia`.
- `src/shared/components/SidebarNav.tsx` — nav entry with `module: 'autonomy'`.
- `src/app/(main)/autonomia/page.tsx` — new.
- `src/features/autonomy/components/AutonomyShell.tsx` — new.
- `src/features/autonomy/hooks/useAutonomyParams.ts` — new.
- `src/features/autonomy/types/index.ts` — new (module/view types only).
- `src/messages/{es,en}.json` — new `autonomy` namespace + settings keys.

## Acceptance criteria

- [ ] With **zero** `installation_modules` rows: no `Autonomía` nav entry for
      any role, `/autonomia` redirects, and this installation's behaviour is
      identical to before the branch — verified by clicking through
      `/chat`, `/deck`, `/board`, `/finanzas`, `/capabilities`, `/settings`.
- [ ] Settings → Módulos lists **Autonomía** alongside Finanzas with the toggle
      off; finances' own row (toggle, mode select, base-currency select) renders
      exactly as before.
- [ ] Toggling on: nav entry appears for owner, admin **and member**;
      `/autonomia` renders the shell within the 30s cache window, no restart.
- [ ] Mode select offers `business` / `family`; `family` shows the reserved
      notice and never an empty board.
- [ ] A `member` session reaches `/autonomia` and sees the shell; a
      not-signed-in request does not.
- [ ] `?view=coverage` deep-links; an unknown `view` falls back to `board`
      without throwing.
- [ ] Both locales complete; `npm run i18n:lint` clean **without** an allowlist
      entry for the new folder.
- [ ] `npm run typecheck` and `npm run build` clean.

## Verification

1. Confirm the no-rows case first — it is the one that protects the live
   installation. `select * from installation_modules` should be untouched.
2. Toggle on/off through the real Settings UI, both directions, checking nav +
   route each time.
3. `curl -s localhost:3000/autonomia -o /dev/null -w '%{http_code} %{redirect_url}'`
   while disabled.
4. Sign in as each role (or temporarily flip `profiles.role`) and confirm the
   nav entry and route access matrix.

## Out of scope

The catalog (PRP 02), any prose (03), any persisted job state (04), the board
itself (05), linkage (06), agent actions (07), docs and the a11y pass (08).
Extracting a shared rail shell. The MAP view.
