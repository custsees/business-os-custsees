# PRP 01: Catalog Schema, Dynamic Radial Math Engine, Color Tokens & i18n

> **Epic:** Software Development Department (`software-dev`)  
> **Status:** ✅ Implemented (2026-08-06)  
> **Target Release:** Business OS v2.4  
> **Dependencies:** None

---

## ✅ Implementation status (2026-08-06)

Shipped bundled with PRP 02 in one PR — this file's own §4 already explains
why: adding a department to `catalog.json` alone trips `departments: 7` in
the validator's frozen `BUSINESS_EXPECTED` immediately, and CI runs that
validator with `AUTONOMY_REQUIRE_FULL_COVERAGE=1`. Splitting them would
leave `main` red between merges, the same reasoning the taxonomy epic's PRP
01+02 already established as precedent in this repo.

§3 (the radial engine math) was already correctly marked obsolete in this
file before this pass started — confirmed unchanged, nothing implemented
there. `data.length` (now 8) is the only input the map needed.

Department added with `blueprint: null`-appropriate structure (jobs, not
this file); CSS token `--dept-software-dev: #6366F1` added, though
confirmed **not functionally required** — `departmentColorVar()`'s own
`var(--dept-<id>, catalog.color)` fallback (the exact fix
`autonomy-map-hardening` shipped for this same class of bug) already
resolves any department with no token, from the catalog's own color. Added
anyway for consistency with every other department having an explicit one.

i18n: department name/sub added to both `copy.es.json`/`copy.en.json`.

One addition beyond this PRP's own text: `icon-registry.ts` needed 7 new
lucide icons (`Code2`, `GitBranch`, `GitPullRequest`, `Bug`, `TestTube2`,
`Boxes`, `Cloud`) — the existing registry has nothing that reads as
"repository," "pull request," "test," or "bug," and the validator rejects
any `job.icon` not in its own duplicate `ICON_REGISTRY_KEYS` list (kept in
sync, per that list's own comment). Not mentioned in this PRP's original
text at all — found while authoring PRP 02's job list.

Verified: `npm run typecheck`, `npm run test`, `npm run i18n:lint`,
`npm run validate:autonomy` (both with and without
`AUTONOMY_REQUIRE_FULL_COVERAGE=1`), `npm run build` — all green. Manual
verification (browser render of the 8-spoke wheel) not performed — no
browser in this environment, the standing gap every autonomy epic before
this one has flagged.

## Goal

Refactor the Autonomy Map radial visualization engine from a hardcoded 7-department heptagram to a dynamic $N$-department engine ($N=8$ when `software-dev` is active). Add the `software-dev` department configuration to `catalog.json`, define the `--color-dept-software-dev` CSS token, and update i18n catalogs.

---

## Detailed Technical Changes

### 1. Catalog & Color Token (`src/features/autonomy/data/catalog.json`)

Add `software-dev` with color `#6366F1` (Indigo/Purple) to the `departments` array:

```json
{
  "id": "software-dev",
  "color": "#6366F1"
}
```

Add CSS token to `src/app/globals.css`:
```css
--color-dept-software-dev: #6366F1;
```

### 2. Bilingual Copy & Metadata (`copy.es.json` & `copy.en.json`)

Add department dictionary entry under `departments`:

**Spanish (`copy.es.json`)**:
```json
"software-dev": {
  "name": "Desarrollo de Software",
  "sub": "Arquitectura, código, automatizaciones, pruebas y despliegues que construyen el software del negocio."
}
```

**English (`copy.en.json`)**:
```json
"software-dev": {
  "name": "Software Development",
  "sub": "Architecture, code, automations, testing, and deployments powering the business software suite."
}
```

### 3. Dynamic Radial Engine Math — ⚠️ ALREADY DONE, DO NOT IMPLEMENT

**This section is obsolete. Verified against the code 2026-08-05: the radial
engine is already N-department dynamic, and has been since the
`autonomy-family-mode` epic's PRP 02.** These PRPs were authored at `85c02bd`,
before that epic merged (`b6f0580`), and describe a codebase that no longer
exists.

The code says so itself:

| File | Current state |
|---|---|
| `useMapEngine.ts:18` | comment: *"`deptCount` (autonomy-family-mode PRP 02) **replaces the hardcoded 7**"* |
| `useMapEngine.ts:24-25` | `useMapEngine(deptCount: number, …)`, `const W_STEP = 360 / deptCount` |
| `useMapEngine.ts:171,239-240` | the modulo wraps already use `deptCount`, not `7` |
| `Spokes.tsx:23` | `const W_STEP = 360 / deptCount`, with `deptCount` a prop |
| `Spokes.tsx:8-11` | comment: *"It happens to draw a heptagram at 7 departments; that shape isn't load-bearing at any other count"* |
| `DepartmentHub.tsx:24,29` | takes `deptCount`, computes `const W_STEP = 360 / deptCount` |
| `SkyView.tsx:40,48` | already passes `deptCount={data.length}` to both children |
| `MapView.tsx:22` | already calls `useMapEngine(departments.length, containerRef)` |

Every code block that followed in this section proposed re-deriving what is
already there, under different variable names (`wStep` vs the existing
`W_STEP`, `departmentCount` vs `deptCount`) — applying it would be a pure
rename with a real chance of regression, and the `|| 8` fallbacks it suggested
would be strictly worse than today's required parameter.

**What actually remains for the map:** nothing structural. Adding the 8th
department to `catalog.json` (step 1) is sufficient — `data.length` becomes 8
and every angle recomputes on its own. Confirm visually, don't refactor.

The one genuinely open question this section should have asked: the fan view's
`SPAN` (`DepartmentHub.tsx:22` — `110°`) and the orbit radii in `Spokes.tsx`
(`R_ORBITS`) are tuned constants, not derived from `deptCount`. Whether an 8th
department makes the 8 hubs visually crowd at `45°` spacing is a **design
judgment to check in a browser**, not a math bug to fix in advance.

#### [MODIFY] [SkyView.tsx](file:///c:/repos/business-os-pedrod2g/src/features/autonomy/components/map/SkyView.tsx)
```typescript
// Replace const W_STEP = 360 / 7 with dynamic step angle:
const deptCount = data.length || 8
const wStep = 360 / deptCount

const focusedAngle = ((focusedIdx * wStep) * Math.PI) / 180
```

#### [MODIFY] [useMapEngine.ts](file:///c:/repos/business-os-pedrod2g/src/features/autonomy/components/map/useMapEngine.ts)
```typescript
// Pass departmentCount into useMapEngine hook:
export function useMapEngine(departmentCount: number = 8) {
  const wStep = 360 / departmentCount

  const nextIdx = (focusedIdx + d + departmentCount) % departmentCount
  const rawIdx = ((-nearestStep / wStep) % departmentCount + departmentCount) % departmentCount
  setFocusedIdx(Math.round(rawIdx) % departmentCount)
}
```

#### [MODIFY] [DepartmentHub.tsx](file:///c:/repos/business-os-pedrod2g/src/features/autonomy/components/map/DepartmentHub.tsx)
```typescript
// Calculate hub position dynamically:
const deptCount = totalDepartments || 8
const wStep = 360 / deptCount
const angleRad = (index * wStep * Math.PI) / 180
```

#### [MODIFY] [Spokes.tsx](file:///c:/repos/business-os-pedrod2g/src/features/autonomy/components/map/Spokes.tsx)
```typescript
// Compute N spokes based on active department count:
export function Spokes({ wheelA, departmentCount = 8 }: { wheelA: number; departmentCount?: number }) {
  const N = departmentCount
  const stepAngle = (2 * Math.PI) / N
  // Render N spokes dynamically
}
```

---

### 4. Validator — the hard gate this epic must clear

`scripts/validate-autonomy-catalog.mjs` freezes the catalog's shape in
`BUSINESS_EXPECTED` (line 53), and **CI runs it with
`AUTONOMY_REQUIRE_FULL_COVERAGE=1`** (`.github/workflows/ci.yml`, added by
`autonomy-family-mode` PRP 04). Adding a department to `catalog.json` trips
`departments: 7` immediately, so **this PRP alone leaves CI red** — PRPs 01
and 02 must land together, or this one must carry the final post-02 numbers.

Update in this file: `departments: 7` → `8`. Everything else
(`jobs`, `skills`, `byDepartment`, `byAutonomy`, `byPresentation`,
`deptAutonomy`) is PRP 02's to raise, since PRP 02 authors the content those
counts describe. See PRP 02 §Validator for the full table.

Run `npm run validate:autonomy` after every catalog edit, not just at the end
— it reports which specific assertion broke, which is far faster than a build
failure.

---

## Verification Plan

### Automated Tests
```bash
npm run typecheck
npm run build
npm run validate:autonomy   # will fail until PRP 02 lands — see §4
npm run i18n:lint
```

### Manual Verification
1. Navigate to `http://localhost:3000/autonomia`.
2. Observe SkyView radial constellation rendering 8 spokes at $45^\circ$ increments.
3. Test smooth wheel snapping between all 8 department hubs using arrow keys and mouse dragging.
4. Verify department tab navigation renders "Desarrollo de Software" with `#6366F1` indigo indicator.
