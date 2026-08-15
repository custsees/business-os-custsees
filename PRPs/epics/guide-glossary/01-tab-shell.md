# PRP 01: Guide tab shell — Concepts becomes a tab

> **Epic:** Guide Glossary (`guide-glossary`)
> **Status:** Not started.
> **Dependencies:** none
> **Branch:** `feat/guide-tab-shell`, from current `main`.
> **Ships:** `/guide` gains reusable tab-routing infrastructure with zero
> visible behavior change — today's page becomes the `concepts` tab, the tab
> bar itself stays hidden until a second tab exists (PRP 02).

---

## Goal

Refactor `/guide` from one un-tabbed page into a shell that can host
multiple views, without changing anything a user sees yet. This PRP is pure
infrastructure + a relocation — no new content, no new nav entry.

## Ground truth (verified 2026-08-14)

- `src/app/(main)/guide/page.tsx` renders `<GuidePage />` directly — no
  query-param handling of any kind on this route today.
- `src/features/guide/components/GuidePage.tsx` renders, in one scroll: a
  shared `<header>` (`t('title')` / `t('subtitle')`, i.e.
  `guide.title`/`guide.subtitle`), a concept-map section
  (`conceptMap.title`/`.subtitle`/`.hint` + `<ConceptMap>` +
  `<DefinitionPanel>`), and `<JourneyGrid>`.
- `src/features/guide/types/index.ts` currently only re-exports types from
  `../data/concepts`, `../data/journeys`, and `./tour` — no tab-related
  types exist in the guide feature yet.
- The established tab-shell pattern lives in
  `src/features/capabilities/types.ts` (`CAPABILITIES_TABS`,
  `DEFAULT_CAPABILITIES_TAB`, `CapabilitiesTabId = (typeof
  CAPABILITIES_TABS)[number]`) and
  `src/features/capabilities/components/CapabilitiesShell.tsx`:
  ```ts
  const TAB_SET = new Set<string>(CAPABILITIES_TABS)
  const rawTab = searchParams.get('tab') ?? DEFAULT_CAPABILITIES_TAB
  const tab: CapabilitiesTabId = TAB_SET.has(rawTab) ? (rawTab as CapabilitiesTabId) : DEFAULT_CAPABILITIES_TAB
  // ...
  router.replace(next === DEFAULT_CAPABILITIES_TAB ? '/capabilities' : `/capabilities?tab=${next}`, { scroll: false })
  ```
  An unknown/stale `?tab=` value falls back to the default rather than
  erroring. `FinancesShell` uses the identical idiom for `?period=`.
- `useTourParam.ts` reads and strips its own `?tour=` param via
  `history.replaceState` — orthogonal to `?tab=`, but PRP verification must
  confirm `/guide?tab=glossary&tour=<id>` doesn't break either param.
- `/guide` is not module-gated beyond the existing `guide` module
  (`src/lib/modules.ts`, enabled by default) and is role-visible to
  `owner`/`admin`/`member` (`src/lib/permissions.ts`). Nothing here changes
  that.

## Detailed changes

### 1. Tab registry — `src/features/guide/types/index.ts`

Add, alongside the existing re-exports:

```ts
export const GUIDE_TABS = ['concepts'] as const
export type GuideTabId = (typeof GUIDE_TABS)[number]
export const DEFAULT_GUIDE_TAB: GuideTabId = 'concepts'
```

Deliberately just `'concepts'` for now — PRP 02 adds `'glossary'` to this
array. The array's length is what decides whether the tab bar renders at
all (see §3), so this isn't a placeholder to fill in later, it's the real
mechanism.

### 2. Extract today's content — `src/features/guide/components/ConceptsView.tsx` (new)

Move `GuidePage.tsx`'s current body (the `<header>` through `<JourneyGrid>`)
into this new component verbatim — same JSX, same i18n keys
(`guide.title`, `guide.subtitle`, `guide.conceptMap.*`), same behavior.
No content or copy changes in this PRP.

### 3. Shell — `src/features/guide/components/GuideShell.tsx` (new)

Mirror `CapabilitiesShell`'s pattern exactly (read `?tab=` via
`useSearchParams`, validate against a `Set` built from `GUIDE_TABS`,
`router.replace` on change, bare `/guide` for the default tab). Render the
tab nav **only when `GUIDE_TABS.length > 1`** — with today's single-entry
array, no nav bar renders and `GuideShell` renders `ConceptsView`
unconditionally, so the page looks pixel-identical to today.

```tsx
{GUIDE_TABS.length > 1 && (
  <nav aria-label={t('tabsLabel')}>
    {GUIDE_TABS.map((id) => renderTab(id))}
  </nav>
)}
{tab === 'concepts' && <ConceptsView />}
```

### 4. Wire the route — `src/app/(main)/guide/page.tsx`

Render `<GuideShell />` instead of `<GuidePage />`. Delete `GuidePage.tsx`
once `ConceptsView.tsx` fully replaces it (don't leave a dead re-export —
nothing else imports `GuidePage` per a repo-wide grep before deleting).

## i18n keys

None new in this PRP — `guide.title`/`.subtitle`/`.conceptMap.*` are
reused verbatim from `ConceptsView`. `guide.tabsLabel` (the `aria-label` on
the nav) is added here even though the nav itself stays invisible until
PRP 02, so PRP 02 doesn't need its own throwaway i18n commit for it.

## Verification Plan

### Automated
```bash
npm run typecheck
npm run i18n:lint
npm run build
```

### Manual (requires a browser — not run in this environment)
1. `/guide` renders identically to `main` before this PRP — same header,
   concept map, journey grid, no visible tab bar.
2. `/guide?tab=concepts` renders the same page (explicit default still
   works).
3. `/guide?tab=bogus` falls back to `concepts`, doesn't error.
4. `/guide?tour=<any real tour id>` still starts a tour — confirms `?tab=`
   and `?tour=` coexist without interference.
5. `member` role session can still reach `/guide` normally.

## Deliberately out of scope for this PRP

- Adding the `glossary` tab itself, its nav entry, or any new content —
  PRP 02.
- Any copy or layout change inside the relocated Concepts content.
