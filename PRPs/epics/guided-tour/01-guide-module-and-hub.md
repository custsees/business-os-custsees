# PRP 01: The `guide` module, the `/guide` route, and the concept hub

> **Epic:** Guided Tour (`guided-tour`)
> **Status:** ✅ Implemented (2026-08-07, PR TBD) — typecheck/test/i18n:lint/build
> all green; the manual browser pass in the Verification Plan is still open,
> per the epic's standing verification-gap note.
> **Dependencies:** none
> **Ships:** a complete, standalone-valuable surface with zero tour machinery

---

## Goal

Create `/guide` — a real route, gated by a new `guide` module — whose landing
page teaches the product's **model**: an interactive SVG concept map where
every node opens a definition panel, and a grid of journey cards that (from
PRP 02 onward) launch tours.

If this epic never shipped another PRP, this page would still be worth
having. That is the acceptance bar.

## Ground truth (verified 2026-08-07)

- `src/lib/modules.ts` — `ModuleId = 'finances' | 'autonomy'`. `DEFAULTS`
  drives everything: `MODULE_IDS` is `Object.keys(DEFAULTS)`, so adding a key
  registers the module in the Settings UI automatically. `autonomy` is
  `enabled: false`; `finances` is `enabled: true`.
- `src/features/modules-admin/components/ModulesSection.tsx` — renders one
  row per module from `useInstallationModules()`, reading
  `t('names.<id>')` and `t('descriptions.<id>')`. **A module with no entry in
  `MODULE_MODES` renders no mode select** — the `guide` module wants none.
  No component change is needed here; only i18n keys.
- `src/app/(main)/autonomia/page.tsx` — the exact server-gate shape to copy:
  `getModuleState(...)`, redirect via `landingRouteFor(role)` when disabled.
- `src/lib/permissions.ts` — `ROUTE_PERMISSIONS`; **default is owner-only**,
  so an unlisted route is invisible to admin and member.
- `src/shared/components/SidebarNav.tsx` — `NAV_LINKS` entries accept an
  optional `module` key which hides the entry when the module is off.
- `src/i18n/config.ts` — `LOCALES = ['es','en']`, `DEFAULT_LOCALE = 'es'`.
- `src/messages/{es,en}.json` — 15 top-level namespaces today. This PRP adds
  a 16th: `guide`.
- `scripts/i18n-lint.mjs` — will fail the build on hardcoded JSX text. Do
  **not** add `src/features/guide/` to `ALLOWLIST_FILES`; this surface is
  new and has no legacy excuse.

**Correction found during implementation:** §8's "link there only for
owner/admin (`ModulesSection` is workspace-tab gated)" undersold the real
gate — `settings/page.tsx:354` renders `ModulesSection` behind `isOwner`
alone, not owner-or-admin. The locked-card Settings link (and PRP 04's
future reuse of the same gate) uses **owner-only**, verified against the
live conditional rather than this PRP's paraphrase of it.

## Detailed changes

### 1. Register the module — `src/lib/modules.ts`

```ts
export type ModuleId = 'finances' | 'autonomy' | 'guide'
```

Add to `DEFAULTS`:

```ts
  // Guided tour + concept hub (guided-tour epic, PRP 01). ON by default,
  // unlike `autonomy`: this is a newcomer aid for white-label installations,
  // and the installation that most needs it is precisely the one nobody has
  // configured yet. A client who doesn't want tours turns it off; the
  // opposite default would mean the feature never appears for its own
  // audience.
  guide: { enabled: true, mode: null, settings: {} },
```

Leave `MODULE_MODES` untouched — `guide` has no modes, and `ModulesSection`
already handles that case (`MODULE_MODES[mod.moduleId] &&`).

`settings` stays `{}` in this PRP. **PRP 04 adds `settings.autoStart`** — do
not add it here, it would be dead config.

### 2. Route permissions — `src/lib/permissions.ts`

```ts
  // Guided tour + concept hub (guided-tour epic). Every role reads: a
  // member is exactly the person most likely to need it, and the page
  // contains no installation data — only authored explanation. Individual
  // tour STEPS are role-gated separately (PRP 03's `requiresRole`).
  '/guide': ['owner', 'admin', 'member'],
```

### 3. Nav entry — `src/shared/components/SidebarNav.tsx`

`BOTTOM_LINKS`, not `NAV_LINKS` — this is "go here to look something up",
which is exactly what that block was created for (PRP 25's comment says so).
Place it **first** in the block, above `/capabilities`:

```ts
  { href: '/guide', labelKey: 'guide', icon: LifeBuoy, module: 'guide' },
```

`LifeBuoy` from `lucide-react`. **Check first:** `BOTTOM_LINKS` is currently
typed `readonly { href, labelKey, icon }[]` with **no `module` key** — unlike
`NAV_LINKS`. Widen its `satisfies` type to include `module?: ModuleId`, and
confirm the render loop applies the same `isModuleEnabled` filter `NAV_LINKS`
does. If it does not, add it — do not special-case.

### 4. The route — `src/app/(main)/guide/page.tsx`

Copy `autonomia/page.tsx`'s gate verbatim, swapping the module id. No mode
resolution (there are no modes):

```tsx
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth-utils'
import { landingRouteFor } from '@/lib/permissions'
import { getModuleState } from '@/lib/modules'
import { GuidePage } from '@/features/guide'

export const metadata = { title: 'Guide' }

export default async function GuideRoute() {
  const { enabled } = await getModuleState('guide')
  if (!enabled) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    const role = user ? await getUserRole(user.id) : null
    redirect(role ? landingRouteFor(role) : '/chat')
  }
  return <GuidePage />
}
```

### 5. Feature folder — `src/features/guide/`

Follow the house feature-folder convention exactly:

```
src/features/guide/
  index.ts                        // export { GuidePage }
  components/
    GuidePage.tsx                 // 'use client'; layout + state
    ConceptMap.tsx                // the hero SVG
    ConceptNode.tsx               // one clickable node
    DefinitionPanel.tsx           // slide-in / side panel for a selected node
    JourneyCard.tsx               // one card in the journeys grid
    JourneyGrid.tsx
  data/
    concepts.ts                   // node/edge graph (ids only, copy via i18n)
    journeys.ts                   // journey manifest (ids only, copy via i18n)
  lib/
    concept-layout.ts             // pure: node coordinates + edge paths
    concept-layout.test.ts
  types/
    index.ts
```

### 6. The concept graph — `src/features/guide/data/concepts.ts`

**Data holds ids and structure only. Every human-readable string lives in
i18n.** This is the same separation the autonomy catalog uses
(`catalog.json` structural, `copy.*.json` prose) and it is what keeps
`i18n:lint` honest.

```ts
export type ConceptId =
  | 'department' | 'job' | 'blueprint' | 'agent'
  | 'build' | 'project' | 'task' | 'evidence' | 'live'

export interface ConceptNodeDef {
  id: ConceptId
  /** Column in the flow, 0-based. Drives layout, not styling. */
  column: number
  /** Row within the column, for the two-track section. */
  row: number
  /** Which surface this concept lives on — the definition panel deep-links here. */
  route: string | null
  /** Module this concept's surface requires; null = always present. */
  requiresModule: ModuleId | null
}

export interface ConceptEdgeDef {
  from: ConceptId
  to: ConceptId
  /** 'flow' = the main path; 'declares' = the Agent→Blueprint back-reference. */
  kind: 'flow' | 'declares'
}
```

The nine nodes and the edges between them are the diagram in the epic
README. Two structural details that matter:

- **`agent → blueprint` is a `declares` edge, not a flow edge.** An agent
  does not come *after* a blueprint in a sequence; it *claims* one via
  `agent_fleet_config.blueprint_ids`. Draw it as a dashed back-edge. Getting
  this wrong would teach the taxonomy incorrectly, which is the one thing
  this page exists to prevent.
- **`job` has two kinds** — staged and always-on — and always-on jobs own
  **no** blueprint (`blueprint: null`), because that work stays human by
  design. The `job` node's definition panel must say this; it is the single
  most counter-intuitive fact in the catalog.

### 7. The definition panel — the disambiguation is the point

Each concept's panel renders, from i18n:

| Field | Key | Content |
|---|---|---|
| Name | `guide.concepts.<id>.name` | "Agent Blueprint" |
| One-liner | `guide.concepts.<id>.summary` | What it is, in one sentence |
| Body | `guide.concepts.<id>.body` | 2–4 sentences of real explanation |
| Example | `guide.concepts.<id>.example` | A concrete instance from the real catalog |
| **Not to be confused with** | `guide.concepts.<id>.notThis` | **Required for `blueprint` and `agent`. Optional elsewhere.** |
| Where to see it | link to `route` | Rendered only if `route !== null` AND its module is enabled |

`notThis` for `blueprint` and `agent` must name the *other* meanings
explicitly — "not the Skills under Capabilities, which are prompt packs an
agent equips", "not the teammates you assign tasks to on the board". Source
the exact distinctions from `docs/AGENT-TAXONOMY.md` §1's table; do not
paraphrase from memory.

### 8. Journey cards — `src/features/guide/data/journeys.ts`

```ts
export interface JourneyDef {
  id: 'automate-a-job' | 'talk-to-your-agent' | 'hire-a-blueprint' | 'read-the-map'
  requiresModule: ModuleId | null
  requiresRole: UserRole[] | null   // null = every role
  /** Filled in by PRP 03/05. Absent = card renders "coming soon", not broken. */
  available: boolean
}
```

In THIS PRP all four are `available: false` and the cards render an inert
"soon" state. PRP 03 flips two, PRP 05 flips the other two. **Do not
scaffold a fake launch handler** — an inert card is honest, a dead button is
not.

**Locked state (epic README hazard #3).** `automate-a-job` and
`read-the-map` carry `requiresModule: 'autonomy'`, which is `enabled: false`
on every fresh clone — the exact white-label first-run this epic targets. A
locked card must:

- render visibly distinct (reduced opacity + a `Lock` icon), and
- show `guide.journeys.lockedHint` naming Settings → Módulos, and
- link there **only for owner/admin** (`ModulesSection` is workspace-tab
  gated); a member sees the hint without a link they cannot use.

`hire-a-blueprint` carries `requiresRole: ['owner','admin']`. Per this
repo's "absent, not forbidden" convention, **hide it entirely for a member**
rather than showing it locked.

### 9. Layout math — `src/features/guide/lib/concept-layout.ts`

Pure functions, no React, unit-tested. This is the only genuinely testable
logic in the PRP, so it carries the test burden:

```ts
export function layoutConcepts(nodes: ConceptNodeDef[], viewport: { width: number; height: number }): PositionedNode[]
export function edgePath(from: PositionedNode, to: PositionedNode, kind: ConceptEdgeDef['kind']): string
```

Test cases to cover: every node gets a position; no two nodes overlap; the
`declares` back-edge produces a path distinct from the same pair's flow path;
layout is stable (same input → identical output, no `Math.random`); a
narrow viewport still yields in-bounds coordinates.

### 10. Theming and motion

- **Both themes.** No hardcoded hex. Use the existing CSS custom properties
  (`--foreground`, `--muted`, `--border-subtle`, `--primary`, `solid-card`).
  The reason mermaid was rejected for this diagram is that it hardcodes
  `theme: 'dark'` — do not reintroduce that failure in SVG.
- **`prefers-reduced-motion`.** `globals.css` honors it in five places. Node
  hover/selection transitions must degrade to instant. Use
  `var(--duration-fast)` / `var(--ease-out-expo)`, not literals.
- **Keyboard.** Nodes are `<button>` elements inside the SVG wrapper (or
  `role="button"` with real `tabIndex`), reachable by Tab, activated by
  Enter/Space. The definition panel takes focus on open and returns it to the
  triggering node on close.
- **Horizontal overflow.** The diagram is wide. It scrolls inside its own
  `overflow-x: auto` container; the page body must never scroll sideways.

## i18n keys

New top-level namespace `guide` in **both** `src/messages/es.json` and
`src/messages/en.json`. Estimated ~90 keys for this PRP.

```
guide.title
guide.subtitle
guide.conceptMap.title
guide.conceptMap.subtitle
guide.conceptMap.hint                 // "Select any step to learn what it means"
guide.concepts.<id>.name              // × 9
guide.concepts.<id>.summary           // × 9
guide.concepts.<id>.body              // × 9
guide.concepts.<id>.example           // × 9
guide.concepts.<id>.notThis           // blueprint + agent required; others omitted
guide.concepts.viewSurface            // "See it in the app"
guide.concepts.notThisLabel           // "Not to be confused with"
guide.journeys.title
guide.journeys.subtitle
guide.journeys.<id>.name              // × 4
guide.journeys.<id>.summary           // × 4
guide.journeys.<id>.duration          // "About 3 minutes"
guide.journeys.soon                   // inert-card label for this PRP
guide.journeys.lockedHint             // names Settings → Módulos
guide.journeys.lockedCta              // owner/admin only
nav.guide                             // sidebar label
settings.modules.names.guide
settings.modules.descriptions.guide
```

`es` is the default locale — **write the Spanish first and make it the good
one**, then translate to English. Every prior epic here that wrote English
first shipped stilted Spanish.

## Verification Plan

### Automated

```bash
npm run typecheck
npm run test          # concept-layout.test.ts must be included
npm run i18n:lint
npm run build
```

Plus a targeted check that the module registered in all three places it has
to (a miss in any one of them fails silently rather than loudly):

```bash
grep -n "guide" src/lib/modules.ts src/lib/permissions.ts src/shared/components/SidebarNav.tsx
```

### Manual (requires a browser — flagged as unverifiable in this environment)

1. `/guide` renders; every one of the 9 nodes is clickable and opens a panel.
2. `blueprint` and `agent` panels both show a "Not to be confused with"
   block naming the other meanings.
3. Toggle the `guide` module off in Settings → Módulos → sidebar entry
   disappears, `/guide` redirects, nothing 403s.
4. With `autonomy` **off** (the default): `automate-a-job` and
   `read-the-map` cards render locked with the Settings hint, not broken.
5. As a `member`: `hire-a-blueprint` is absent entirely; the locked-card
   hint appears without a Settings link.
6. Both themes, both locales, and a 375px-wide viewport with no horizontal
   body scroll.
7. Tab through the diagram; Enter opens a panel; Esc closes and returns
   focus.

## Deliberately out of scope for this PRP

- Any tour overlay, spotlight, coach mark, or `data-tour` attribute — PRP 02.
- Making journey cards launchable — PRP 03/05.
- `settings.autoStart` or any control surface beyond the module toggle — PRP 04.
- Secondary mermaid explainer diagrams. The hero SVG is the deliverable; a
  second diagram type before the first one is proven is speculative.
