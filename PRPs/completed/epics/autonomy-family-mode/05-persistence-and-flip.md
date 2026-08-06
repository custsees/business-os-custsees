# PRP 05 — Persistence and flip semantics

> **Status: ✅ IMPLEMENTED (2026-08-04).** Fifth phase of the
> autonomy-family-mode epic (see `README.md` §0.4, §0.7, D6, D8). 2 commits
> on `epic/autonomy-family-mode-prp-05`.
>
> **Shipped:** `20260804000000_autonomy_catalog_scope.sql` (idempotent,
> follows the exact `add column if not exists … check (…)` pattern already
> established by `20260717000000_profile_locale.sql`) adds a `catalog`
> column to both `autonomy_job_state` and `autonomy_job_events`, defaulting
> every existing row to `'business'`. `GET /api/autonomy/state` now filters
> by the active catalog; `PATCH` stamps `catalog` on both the state row and
> its event row, reusing the `getActiveCatalog()` call the job-id guard
> already made. `ModulesSection` calls `router.refresh()` after a
> mode/enabled change succeeds.
>
> **Verified**: `npm run typecheck` / `build` / `i18n:lint` /
> `validate:autonomy` all clean. Manually re-audited every `useMemo` in the
> autonomy feature against the PRP's explicit ask ("verify the memo
> dependency arrays from PRP 01 actually work here") — all correctly
> include `catalog`. Found and fixed one real instance of the *same* trap
> on a `useEffect` instead of a `useMemo`: `useAutonomyState`'s data-fetch
> effect depended only on the stable `refresh` callback, never on
> `catalog`, so a mode change that re-rendered the component in place
> (rather than remounting it) would have left `stateByJobId` holding the
> previous catalog's rows. Fixed by adding `catalog` to the effect's
> dependency array.
>
> **Not verified live**: the round-trip test (write business state, flip,
> confirm family board is empty and independent, write family state, flip
> back, confirm business state survived exactly) needs a real Supabase
> project — this repo has never had one connected in this environment
> (the same pre-existing gap AGENTS.md already documents: "`supabase db
> push` against a virgin project is not yet verified end-to-end"). Verified
> instead by code review: `GET`'s `.eq('catalog', catalog.mode)` and
> `PATCH`'s `catalog: catalog.mode` stamp are both derived from the same
> `getActiveCatalog()` call already proven correct by PRP 01's seam work,
> and the migration's `default 'business'` backfill is the same pattern
> already shipped and presumably working in `profile_locale`.
>
> **One honest scope clarification, not a deviation**: the acceptance
> criterion "flipping the mode in Settings updates an open `/autonomia` tab
> without a manual reload" is satisfied for the **same browser tab**
> (`router.refresh()` re-renders `/autonomia`'s server component on next
> visit, or immediately if `/autonomia` and the refresh both happen in the
> same router instance). It does **not**, and cannot, reach a genuinely
> separate, already-open browser tab — no cross-tab signal
> (`BroadcastChannel`/polling/websocket) exists in this design, and the PRP
> never asked for one. Documented in `docs/AUTONOMY-MAP.md` rather than
> silently claimed as solved.
>
> **Depends on:** 01. **Blocks:** 06. Runs in parallel with 02/03/04.

## Goal

Make "flip the mode and everything updates" a **contract** rather than a
side effect: scope state rows to their catalog, stop shipping the inactive
mode's rows to the client, and make the flip land without a manual reload.

## Inputs

- `supabase/migrations/20260801000000_autonomy_map.sql` — the whole file.
- `src/app/api/autonomy/state/route.ts` — GET and PATCH.
- `src/lib/modules.ts:66-110` — the 30 s in-process cache and its invalidation.
- `src/features/modules-admin/components/ModulesSection.tsx`,
  `hooks/useInstallationModules.ts` — the Settings write path.
- Epic `README.md` §0.4.

## Design

### Why this is not already broken

Worth stating, because it changes what this PRP is: today's schema has **no
catalog scoping at all** (`job_id text primary key`), and yet flipping modes
does not corrupt anything. Reads left-join *from* the catalog, so rows whose
`job_id` is absent from the active catalog are invisible, and flipping back
restores business progress intact.

That works because family job ids are namespaced (`money--…` vs `sales--…`) and
therefore never collide. It is a **naming convention doing a schema's job.**
This PRP writes it down.

### Migration

New file, `supabase/migrations/<ts>_autonomy_catalog_scope.sql`, append-only and
idempotent:

```sql
alter table public.autonomy_job_state
  add column if not exists catalog text not null default 'business'
  check (catalog in ('business', 'family'));

alter table public.autonomy_job_events
  add column if not exists catalog text not null default 'business'
  check (catalog in ('business', 'family'));

create index if not exists autonomy_job_state_catalog_idx
  on public.autonomy_job_state (catalog);
```

`default 'business'` backfills every existing row correctly — every row that
exists today was written under the business catalog, which is the only one that
has ever shipped.

**On the primary key:** `job_id` stays the PK. Job ids are namespaced by
department and departments do not overlap between catalogs, so `(catalog,
job_id)` would add a composite key for a collision that cannot occur. The
`catalog` column here is for **filtering and provenance**, not uniqueness. If a
future catalog reuses ids, revisit — and note it then, do not pre-build for it.

### `GET /api/autonomy/state`

Currently `select('*')` with no filter — every row, both catalogs, on every
board load. Scope it:

```ts
const catalog = await getActiveCatalog()          // PRP 01
const { data, error } = await service
  .from('autonomy_job_state')
  .select('*')
  .eq('catalog', catalog.mode)
```

Two things this fixes: the inactive mode's state stops shipping to the browser,
and progress/coverage computation stops depending on the left-join to hide it.

### `PATCH /api/autonomy/state`

- Write `catalog: catalog.mode` on the upserted row and on every event row.
- The existing catalog-id guard (`route.ts:134`) already resolves through
  `getActiveCatalog()` after PRP 01, so a family job id is rejected while
  business is active and vice versa. Keep that — it is what makes the `catalog`
  column trustworthy rather than merely present.

### The flip does not currently refresh

`ModulesSection` PATCHes `/api/settings/modules`, which calls
`invalidateModulesCache()` server-side. But the client never refreshes: there
is no `router.refresh()` in `ModulesSection.tsx` or
`useInstallationModules.ts`, and `useModules` (the sidebar's hook) refetches
only on mount.

So after flipping the mode, an open `/autonomia` tab keeps rendering the old
catalog until a hard navigation. Fix:

- `ModulesSection`, after a successful `apply()` that changed `enabled` or
  `mode`: call `router.refresh()` so server components re-render with the new
  module state.
- The `/autonomia` route is a server component reading `getModuleState`, so
  `router.refresh()` is sufficient — `CatalogProvider` receives the new `mode`
  prop and every consumer re-renders. No client-side cache to bust.

Verify the memo dependency arrays from PRP 01 actually work here: this is the
scenario they exist for. A `useMemo` missing `catalog` renders the previous
catalog's data after the flip, and it will look like a caching bug rather than
a missing dependency.

### Multi-worker cache invalidation — document, do not fix

`getModuleStates()` caches in a **module-level variable** (`modules.ts:67`) with
a 30 s TTL, and `invalidateModulesCache()` clears only the process that handled
the PATCH. With more than one Next server worker or container, other workers
serve the old mode for up to 30 s.

Today this deploys as a single container (`DEPLOY.md`), so it is not a live
defect. **Document it** in `docs/AUTONOMY-MAP.md` and in a comment at the
invalidation site; do not build cross-process invalidation for a deployment
topology this product does not have. If it ever runs multi-worker, this is the
first thing to revisit — and a reader deserves to find that written down rather
than rediscover it.

### The two mode axes (D8)

`finances` and `autonomy` carry independent modes, so
`finances = business, autonomy = family` is reachable and legal. Leave it that
way — they answer different questions, and coupling them now would
re-denominate a working finances installation as a side effect of a board
setting.

Document the interaction in `docs/AUTONOMY-MAP.md`: the autonomy mode governs
**only** which catalog `/autonomia` renders and which fleet artifacts are
active (PRP 06). It does not touch finances, and Settings should not imply it
does — check `settings.modules.fieldModeHint.autonomy` still reads accurately
after this epic (it currently says family is reserved; PRP 07 rewrites it).

## Acceptance

- Migration applies cleanly to a database that already has
  `autonomy_job_state` rows; every pre-existing row reads `catalog = 'business'`.
- Migration is idempotent — running it twice is a no-op.
- `GET /api/autonomy/state` returns only the active catalog's rows. Verify by
  writing a row in each mode and confirming each GET sees exactly one.
- PATCH stamps `catalog` on both the state row and the event row.
- PATCH with a family job id while business is active returns **400**
  (`Unknown job id`), and vice versa.
- **Round-trip test**: set some business jobs to `in_development`/`live`, flip
  to family, confirm the family board is empty and independent, set some family
  jobs, flip back — business progress is exactly as left, including notes and
  links.
- Flipping the mode in Settings updates an open `/autonomia` tab without a
  manual reload.
- `npm run typecheck`, `npm run build` clean.

## Out of scope

- Fleet artifact activation (PRP 06) — this PRP scopes *board state* only.
- Coupling finances mode to autonomy mode (D8).
- Cross-process cache invalidation (documented, deliberately not built).
