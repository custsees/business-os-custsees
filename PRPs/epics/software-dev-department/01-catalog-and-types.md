# PRP 01: Catalog Schema, Dynamic Radial Math Engine, Color Tokens & i18n

> **Epic:** Software Development Department (`software-dev`)  
> **Status:** Proposed Blueprint  
> **Target Release:** Business OS v2.4  
> **Dependencies:** None

---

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

### 3. Dynamic Radial Engine Math

Currently, `SkyView.tsx`, `useMapEngine.ts`, `DepartmentHub.tsx`, and `Spokes.tsx` assume 7 departments with hardcoded `360 / 7` angles. Refactor them to compute `W_STEP` dynamically based on department count.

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

## Verification Plan

### Automated Tests
```bash
npm run typecheck
npm run build
```

### Manual Verification
1. Navigate to `http://localhost:3000/autonomia`.
2. Observe SkyView radial constellation rendering 8 spokes at $45^\circ$ increments.
3. Test smooth wheel snapping between all 8 department hubs using arrow keys and mouse dragging.
4. Verify department tab navigation renders "Desarrollo de Software" with `#6366F1` indigo indicator.
