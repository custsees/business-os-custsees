# PRP 02 — Deshardcode the business shape

> **Status: ✅ IMPLEMENTED (2026-08-04).** Second phase of the
> autonomy-family-mode epic (see `README.md` §0.2). 4 phases, 4 commits on
> `epic/autonomy-family-mode-prp-02`.
>
> **Verified**: `npm run typecheck` / `build` / `i18n:lint` /
> `validate:autonomy` / `verify:catalog-seam` all clean. Every business
> department's colour resolves to its catalog hex, none to `--muted`
> (checked programmatically). The wheel's index math verified at
> `deptCount=5` via a standalone simulation — forward/backward stepping and
> the snap-to-nearest-spoke logic both stay in `[0, 4]` across a wide angle
> sweep, no out-of-range hub.
>
> **One deviation from the design, simpler than specified**:
> `departmentColorVar()` ships as `(dept: Department | undefined) => string`
> using CSS's own `var(--dept-<id>, <catalog-color>)` fallback syntax —
> not the `(dept: Department | string, catalog?: Catalog) => string` the
> design sketched. The browser's CSS engine already does the "prefer a
> themed token, else the catalog's literal colour" resolution for free; no
> JS-side detection or catalog parameter needed. A side effect: **no
> `--dept-*` CSS tokens were added to `globals.css`** for a family palette
> that doesn't exist until PRP 03 — the fallback covers it, so there was
> nothing to add yet. PRP 03 should pick real family department colours and
> check them against `--muted` per this PRP's original contrast note
> (`--dept-records`'s provisional `#94A3B8` in particular).
>
> **Not verified live**: the 5-department wheel render (dive/rise, ←/→
> cycling through all 5 with no visual glitch) — no browser available in
> this environment, consistent with this epic's and the prior map epics'
> documented gap. Verified by math simulation instead (above); a human
> should confirm the visual once a real second catalog exists (PRP 03).
>
> **Depends on:** 01. **Blocks:** 03, 04.

## Goal

Remove every place the views assume *these seven business departments*, so a
catalog with different ids, a different count, or different icons renders
correctly instead of degrading silently.

Still no family content — this PRP is verified against the business catalog
plus a throwaway fixture. Business mode must remain visually identical.

## Inputs

- Epic `README.md` §0.2 — the table of hardcoded sites, all line-referenced.
- `src/features/autonomy/lib/department-color.ts` (17 lines, the whole file).
- `src/app/globals.css:144-150` — the `--dept-*` block.
- `src/features/autonomy/components/map/{Spokes,DepartmentHub}.tsx`,
  `map/useMapEngine.ts` — the three `7`s.
- `src/features/autonomy/lib/icon-registry.ts`.

## Design

### Department colour — the silent-grey bug

`departmentColorVar()` maps 7 business ids to `var(--dept-*)` and falls back to
`var(--muted)`. Under a family catalog **every department resolves to muted** —
the board, the map wheel and the coverage bars all go grey, and nothing errors.

The catalog already carries the colour: `catalog.json`'s `departments[]` has a
`color` hex per department, surfaced as `Department.color` by the data layer and
**currently ignored by this helper**. That is the fix.

```ts
export function departmentColorVar(dept: Department | string, catalog?: Catalog): string
```

Prefer resolving from the `Department` object the caller almost always already
has. Keep a CSS-variable indirection for the business ids so existing theming
(and anything that overrides `--dept-sales` downstream) keeps working:

- If a `--dept-<id>` custom property is defined, use it.
- Otherwise fall back to the catalog's literal `color` hex.
- Only if both are missing, `var(--muted)` — and that path now means "this
  department is genuinely malformed", not "this is a family department".

Add the 7 family `--dept-*` tokens to `globals.css` in the same block, both
themes. **Contrast requirement:** `--dept-records` is slate-family
(`#94A3B8`) and sits uncomfortably close to `--muted`. Department colour must
never read as *disabled* (`docs/AUTONOMY-MAP.md`, colour marks *which*
department, never *what state*). Check it against `--muted` in light and dark
before accepting it; pick a different hue if it reads as greyed-out.

### The map's hardcoded 7

Three files, four sites:

| File | Site |
|---|---|
| `map/Spokes.tsx:9-10` | `const N = 7`, `const W_STEP = 360 / N` |
| `map/DepartmentHub.tsx:17` | `const W_STEP = 360 / 7` |
| `map/useMapEngine.ts:5` | `const W_STEP = 360 / 7` |
| `map/useMapEngine.ts:165,233-234` | `(focusedIdx + d + 7) % 7`, `((-nearestStep / W_STEP) % 7 + 7) % 7`, `Math.round(rawIdx) % 7` |

`W_STEP` becomes a function of the live department count. `useMapEngine` already
takes a container ref; give it the count too (or the catalog — it is a hook, so
`useCatalog()` is available, but an explicit argument keeps it testable):

```ts
export function useMapEngine(deptCount: number, containerRef?: RefObject<HTMLElement | null>)
```

The modulo sites at `:165` and `:233-234` are the dangerous ones — with a count
below 7 they index past the end of the department array, and the focus-snap
math lands on a hub that does not exist. Both must use the live count.

`Spokes.tsx:22`'s comment says "Pre-calculate 7 primary hub positions for
fractal heptagram webbing." The webbing is genuinely heptagram-shaped by
design. With family also shipping 7 (D4) this stays correct; update the comment
to say the geometry follows the department count and *happens* to be a
heptagram at 7, so the next reader does not assume 7 is load-bearing.

**Verification without family content:** temporarily point `buildCatalog` at a
5-department fixture and confirm the wheel renders 5 evenly-spaced hubs, dive
and rise work, and `←`/`→` cycle correctly through all 5 without an
out-of-range hub. Revert the fixture before committing; note the result in the
status block.

### Icon registry

`icon-registry.ts` is an explicit lucide allowlist so bundlers can tree-shake
(~1500 unused icons). An unknown name silently returns `Circle`.

Family jobs need icons the business catalog never referenced. Add at minimum:
`Home`, `Utensils`, `ShoppingCart`, `Baby`, `Dog`, `HeartPulse`, `Pill`,
`Stethoscope`, `GraduationCap`, `Car`, `Plane`, `Luggage`, `Wrench`, `Trash2`,
`Shirt`, `Bed`, `Lightbulb`, `Thermometer`, `PiggyBank`, `KeyRound`.

PRP 03 finalises the actual list from the authored catalog — this is the
starting set. Keep the explicit-named-import structure; do **not** switch to a
dynamic namespace lookup to avoid maintaining the list.

**Add a guard**: the validator (PRP 03) should fail on any job whose `icon` is
not in the registry. Silently rendering `Circle` for a typo'd icon name is the
same class of bug as the grey-department one — recoverable, invisible, and it
ships.

### `BoardView`'s `'sales'` fallback

`board/BoardView.tsx:26`:

```ts
const activeDeptId = dept && departments.some(d => d.id === dept) ? dept : (departments[0]?.id ?? 'sales')
```

The `?? 'sales'` only fires when `departments` is empty, in which case a
hardcoded business id renders an empty board. Drop the literal and render an
explicit empty state instead — a catalog with no departments is a data bug and
should look like one.

### `knowledgeBaseLabel`

`map/Spokes.tsx`'s hub core reads "Company Knowledge Base" /
"Base de Conocimiento" from `autonomy.map.knowledgeBaseLabel`, a mode-shared
namespace. Split into `autonomy.map.knowledgeBase.business.*` and
`.family.*` (label + hint), selected by `catalog.mode`. The family wording
should point at the Artificial Brain, which is the household equivalent.

Both locales, both modes. `npm run i18n:lint` must stay clean.

## Acceptance

- `npm run typecheck`, `npm run build`, `npm run i18n:lint`,
  `npm run validate:autonomy` all clean.
- Business mode renders **pixel-identical**: board department tabs, map wheel,
  coverage bars, skills cards — same colours, same positions, same counts.
- 5-department fixture check passes (§Design), then reverted.
- No `--dept-*` lookup resolves to `var(--muted)` for any department in either
  catalog; verified by a grep-free runtime check or by eye across all 7.
- `--dept-records` (or its replacement) is visually distinct from `--muted` in
  **both** themes.

## Out of scope

- Family catalog content (PRP 03/04) — this PRP is verified with fixtures.
- `board-model.ts`'s `WAVES = [1,2,3,4]` — family keeps 4 waves (D5), so it is
  correct as written. Leave it.
- The map's missing `?dept=` deep-link — still out of scope (epic non-goals).
