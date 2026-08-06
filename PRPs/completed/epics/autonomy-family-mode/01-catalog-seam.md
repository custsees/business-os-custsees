# PRP 01 — Catalog seam

> **Status: ✅ IMPLEMENTED (2026-08-04).** First phase of the
> autonomy-family-mode epic (see `README.md` §0.1). 6 phases, 6 commits on
> `epic/autonomy-family-mode-prp-01`.
>
> **Verified**: `npm run typecheck` / `build` / `i18n:lint` /
> `validate:autonomy` all clean, plus the PRP's own acceptance test —
> `scripts/verify-catalog-seam.mjs` deep-compares every accessor's output
> between the pre-seam singleton and `buildCatalog('business')` across both
> locales, every documented `getJobs()` filter, and all 165 job ids + 78
> skill ids. **Byte-for-byte equivalent, zero differences.**
>
> Real accessor call sites turned out to be **19 across 16 files**, not 43 —
> the original grep-based count (README §0.1, this file's own §"Call sites")
> included files that only import `Job`/`Department`/`Autonomy` as *types*,
> which need no migration. `job-brief.ts` and `suggest-links.ts` in
> particular take a `Job`/`DeckInventory` object directly and call no
> accessor at all — left untouched. Corrected here rather than in the
> README so the epic's own ground-truth numbers stay honest.
>
> One process note, not a design deviation: the phase-1 commit was rebuilt
> once after an internal review caught that its first version had already
> deleted the deprecated top-level wrappers before committing — meaning
> that commit alone wouldn't have compiled if checked out in isolation,
> breaking the "every phase compiles standalone" discipline this repo's
> PRPs hold to. Fixed via a local, unpushed `git reset --soft` + restage
> before anything left this machine; verified in a `git worktree` (isolated
> from the main working copy, sharing only the same node_modules) that the
> corrected phase-1 commit typechecks clean on its own. That worktree check
> is also the one thing **not** repeated for phases 2-6: its teardown
> coincided with the `daemon/` directory briefly emptying on disk (all 113
> files, fully tracked, recovered losslessly via `git restore daemon/` —
> nothing was lost, nothing was ever unstaged there). Root cause not
> isolated with confidence; rather than repeat an unexplained risky step 5
> more times, phases 2-6 were verified by the safer combination of (a) the
> file groups being self-contained by design — documented per-phase in
> §"Call sites" — and (b) a full `npm run typecheck`/`build` pass against
> the complete cumulative working tree after every phase.
>
> **Depends on:** nothing. **Blocks:** 02, 03, 04, 05, 06, 07.

## Goal

Give the data layer a **mode parameter** where today it has a compile-time
singleton, without changing a single pixel of what business mode renders.

This PRP ships **zero user-visible change**. Its entire acceptance criterion is
that business mode is byte-identical afterwards. That is unusual enough to
deserve real verification, not just a typecheck — see §Acceptance.

## Inputs (read these)

- `src/features/autonomy/data/index.ts` — the whole file. 286 lines, 12
  accessors, one static import.
- Epic `README.md` §0.1 (the defect), §D3 (the chosen seam).
- `src/features/autonomy/hooks/useAutonomyParams.ts` — the existing pattern for
  reading URL/derived state client-side; the new context sits beside it.
- `src/lib/modules.ts` — `getModuleState('autonomy')` is the server-side source
  of the active mode.

## Design

### The factory

`data/index.ts` keeps every exported type and every accessor **name**. What
changes is that the accessors move behind a factory:

```ts
export interface Catalog {
  getDepartments(locale?: Locale): Department[]
  getStages(locale?: Locale): Stage[]
  getSkill(id: string, locale?: Locale): Skill | undefined
  getSkills(locale?: Locale): Skill[]
  getJob(id: string, locale?: Locale): Job | undefined
  getJobs(locale?: Locale, filter?: JobFilter): Job[]
  getJobsByDepartment(departmentId: string, locale?: Locale, filter?: Omit<JobFilter, 'department'>): Job[]
  getJobsBySkill(skillId: string, locale?: Locale): Job[]
  getSkillDepartment(skillId: string, locale?: Locale): Department | undefined
  getCounts(): CatalogCounts
  /** Which catalog this is — needed by PRP 05's state scoping. */
  readonly mode: AutonomyMode
}

export function buildCatalog(mode: AutonomyMode): Catalog
```

`buildCatalog` is **memoized per mode** in a module-level `Map`. Both catalogs
are static JSON with no I/O, so building both eagerly would also be fine; the
memo just avoids re-running `buildJob` closures on every call.

The existing private helpers (`resolveString`, `buildSkill`, `buildJob`,
`OTHER_LOCALE`) move inside the factory closure or take the raw catalog as an
argument. **No behaviour changes in any of them** — in particular the
`es → en → [id]` fallback marking and the `always_on` empty-field invariants at
`index.ts:222-238` must be preserved exactly.

Until PRP 03 lands there is only one catalog on disk, so `buildCatalog('family')`
returns the **business data** with `mode: 'family'`. That is deliberate and
temporary: it keeps this PRP a pure refactor. PRP 03 swaps in the real family
JSON, and its own acceptance covers that.

### Client access — `CatalogProvider`

Client components cannot call `getModuleState` (service-role only). The mode is
resolved **server-side** in `src/app/(main)/autonomia/page.tsx`, which already
reads it, and handed down:

```tsx
// page.tsx (server) — already has `mode` from getModuleState('autonomy')
return <AutonomyPage mode={isAutonomyMode(mode) ? mode : 'business'} />

// AutonomyPage (client)
export function AutonomyPage({ mode }: { mode: AutonomyMode }) {
  if (mode === 'family') return <ReservedModeNotice />   // deleted in PRP 07
  return (
    <CatalogProvider mode={mode}>
      <AutonomyShell />
    </CatalogProvider>
  )
}
```

`CatalogProvider` lives at `src/features/autonomy/data/CatalogProvider.tsx` and
exposes exactly one hook:

```ts
export function useCatalog(): Catalog
```

It throws with a clear message if used outside the provider — a silent fallback
to the business catalog is exactly the class of bug this epic exists to remove.

**Why context and not a prop:** the accessors are used 6 levels deep
(`BoardView` → `LaneRow` → `JobCard` → `JobDrawer` → `Ladder`), across three
independent view trees. Threading a prop through would touch far more lines than
the 43 call sites and would invite someone to reach for the module-level import
instead.

### Server access

API routes resolve per request — no context available and no caching beyond
what `getModuleState` already does (30 s in-process, invalidated on write):

```ts
// src/features/autonomy/data/server.ts
export async function getActiveCatalog(): Promise<Catalog> {
  const { mode } = await getModuleState('autonomy')
  return buildCatalog(isAutonomyMode(mode) ? mode : 'business')
}
```

Two consumers:

- `src/app/api/autonomy/state/route.ts:134` — `getJob(jobId)` becomes
  `(await getActiveCatalog()).getJob(jobId)`. This is what unblocks family
  writes; today they would all 400.
- `src/app/api/openclaw/action/route.ts:601` — `getJobs('es', filter)` becomes
  `(await getActiveCatalog()).getJobs(locale, filter)`.

### Adjacent fix: the hardcoded agent locale

`handleQueryJobs` passes a literal `'es'`. That is a **pre-existing bug** — an
`en` installation gets Spanish job names back from the `query_jobs` agent tool.
Since this PRP is already rewriting that exact line, fix it here rather than
leaving a known-wrong literal behind: resolve the locale the same way other
daemon-facing routes do, defaulting to `es` when unavailable.

Called out explicitly so it reads as deliberate scope, not drift. If resolving
the installation locale server-side turns out to need its own plumbing, leave
the `'es'` default in place, add a `// TODO` naming this PRP, and say so in the
status block — do not grow this PRP into a locale epic.

### Call sites

43 accessor calls across 28 files. All follow the same mechanical shape:

```diff
- import { getDepartments, getJobsByDepartment } from '../../data'
+ import { useCatalog } from '../../data/CatalogProvider'
  ...
+ const catalog = useCatalog()
- const departments = useMemo(() => getDepartments(locale), [locale])
+ const departments = useMemo(() => catalog.getDepartments(locale), [catalog, locale])
```

Files (from grep, verified 2026-08-04):

```
api/autonomy/state/route.ts              lib/board-model.ts
api/openclaw/action/route.ts             lib/job-brief.ts
components/CoverageView.tsx              lib/match-skill-coverage.ts
components/board/AlwaysOnBand.tsx        lib/progress.ts
components/board/BoardView.tsx           lib/suggest-links.ts
components/board/BuildJobButton.tsx      components/map/DepartmentHub.tsx
components/board/DepartmentTabs.tsx      components/map/FanView.tsx
components/board/Headline.tsx            components/map/JobNodeMap.tsx
components/board/JobCard.tsx             components/map/MapView.tsx
components/board/JobDrawer.tsx           components/map/SkyView.tsx
components/board/Ladder.tsx              components/map/map-theme.ts
components/board/LaneRail.tsx            components/skills/SkillCard.tsx
components/board/LinkPicker.tsx          components/skills/SkillDrawer.tsx
components/board/StageRibbon.tsx         components/skills/SkillsView.tsx
```

**The four `lib/` modules are pure functions, not components** — they must take
a `Catalog` argument rather than calling a hook. `buildBoardModel(deptId, locale)`
becomes `buildBoardModel(catalog, deptId, locale)`, and so on for
`job-brief.ts`, `match-skill-coverage.ts`, `progress.ts`, `suggest-links.ts`.
Keeping them pure is what lets the verification script in §Acceptance exercise
them without React.

### Memo dependency arrays

Several call sites wrap accessors in `useMemo`. Every one of them gains
`catalog` in its dependency array. Miss one and the view keeps rendering the
previous mode's data after a flip — silent, and exactly the kind of bug that
survives a typecheck. Grep for `useMemo` in the 28 files and check each.

## Acceptance

- `npm run typecheck`, `npm run build`, `npm run i18n:lint` clean.
- `npm run validate:autonomy` unchanged and passing.
- **Equivalence script** (`scripts/verify-catalog-seam.mjs`, new): imports the
  pre-refactor accessors from git (`git show HEAD~1:…`) and `buildCatalog('business')`,
  then deep-compares, for **both locales**:
  - `getDepartments`, `getStages`, `getSkills`, `getCounts` — full output
  - `getJobs()` with no filter, and with each of `presentation`, `autonomy`,
    `wave`, `department` set to every valid value
  - `getJob(id)` and `getJobsBySkill(id)` for **every** id in the catalog
  - `getSkillDepartment(id)` for every skill id

  Any difference fails the script. This is the real acceptance test; the
  typecheck only proves it compiles.
- Manual: `/autonomia` in business mode — board, map, coverage and skills all
  render exactly as before, including department colours, counts in headlines,
  and the map wheel.
- `useCatalog()` outside a provider throws a named error (verify by temporarily
  mounting a consumer outside it, then revert).

## Out of scope

- Any family content (PRP 03/04).
- `ReservedModeNotice` still renders for family — deleting it is PRP 07.
- The hardcoded `7` and department colours (PRP 02) — this PRP touches the
  same files but changes only data access, to keep the equivalence diff readable.
