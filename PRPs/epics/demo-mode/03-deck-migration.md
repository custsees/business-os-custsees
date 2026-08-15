# PRP 03: Deck migration

> **Epic:** Demo Mode (`demo-mode`)
> **Status:** Not started.
> **Dependencies:** PRP 01.
> **Branch:** `feat/demo-mode-deck`, from `main` after PRP 01.
> **Ships:** `?mock=1` deleted from the server route, the Deck's own toggle
> retired, `buildMockOverview()` moved to the client, and its Spanish-only
> content translated.

---

## Goal

Fold the app's one *working* demo toggle into the shared switch, and in doing
so close the server-side door the epic's interception rule exists to close.

## Ground truth (verified 2026-08-15)

- `src/app/api/deck/overview/route.ts` line 41: `if
  (req.nextUrl.searchParams.get('mock') === '1') return
  NextResponse.json(buildMockOverview())`. It sits **after**
  `requireDeckUser()`, so it is session-gated today — but it is a demo-data
  branch inside a server route, which is exactly what the epic forbids going
  forward.
- `src/features/deck/lib/mock.ts` exports `buildMockOverview()` and
  `buildMockMapData()`. Both are **pure** — `mulberry32`, `Date.now()`, and
  literal arrays. No `node:` imports, no Supabase, no env. They can be imported
  from a client component unchanged.
- `src/shared/stores/deck-store.ts` holds `demo: boolean` in memory only;
  `useDeckOverview.ts` owns `toggleDemo()` and appends `?mock=1`.
- `DeckShell.tsx` renders both the toggle button (`deck.demoToggle`) and the
  badge (`deck.demoBadge`). `ProjectsView` takes a `demo` prop;
  `MapView` derives its own from `overview.mock === true`.
- **The mock's prose is Spanish-only** (hazard 4): 8 session prompts, 6 cron
  labels + their `prompt`/`lastResult` strings, 6 skill descriptions, the
  persona excerpt template, and 4 project names in `buildMockMapData()` —
  roughly 30 strings.

## Detailed changes

### 1. Delete the server branch

Remove the `?mock=1` check and the `buildMockOverview` import from
`src/app/api/deck/overview/route.ts`. After this PRP no server route in the
repo can construct demo data — state that in the route's header comment so it
isn't reintroduced.

### 2. Move the mock to the client

`useDeckOverview` checks `useDemoMode()`. When on, it sets
`buildMockOverview()` into the store and skips the fetch entirely. `rescan()`
already special-cases demo (it reloads the mock rather than hitting
`/api/deck/scan`); that logic survives, minus the fetch.

`overview.mock === true` stays as the payload marker — `MapView` reads it and
there is no reason to change that seam.

### 3. Retire the toggle, keep the badge

Delete the toggle button from `DeckShell.tsx`, `toggleDemo` from
`useDeckOverview`, and `demo`/`setDemo` from `deck-store.ts` (demo state now
comes from the cookie, not a second store field). Replace the inline badge with
`<DemoBadge />` and delete `deck.demoToggle`; repoint `deck.demoBadge` /
`deck.demoHint` to the shared `common.demo.*` keys.

`ProjectsView`'s `demo` prop can either stay (fed from the hook) or read the
hook directly. Prefer reading the hook — one fewer prop threaded through
`DeckShell`, and consistent with how every other surface in this epic will do
it.

### 4. Translate the mock content (hazard 4)

Per the epic's rule — **demo content is data, demo chrome is i18n** — move the
prose out of `mock.ts` literals into a bilingual data file following
`src/features/autonomy/data/copy.{es,en}.json`'s precedent, keyed by locale.
`buildMockOverview()` takes a locale argument and reads from it.

Do not push this prose through `messages/*.json`; it is dataset content, and
`i18n:lint` does not require it there.

## Non-goals

- No visual redesign of any Deck view.
- No change to the real data path — with demo off, `/deck` behaves exactly as
  it does today.
- `/api/deck/map`, `/api/deck/usage`, `/api/deck/recall` are untouched. If a
  view calls one of them while demo is on and gets real data, note it; wiring
  every Deck sub-endpoint to the mock is out of scope unless the view visibly
  breaks.

## Acceptance

- `grep -rn "mock=1" src/` returns nothing.
- With demo on, `/deck` renders every widget populated — Home, Library, Map,
  Sessions, Projects, Timeline — with **no network call to
  `/api/deck/overview`**.
- With demo off, `/deck` is identical to today, including the daemon-offline
  and `scannedAgo` chrome.
- The demo Deck reads entirely in `en` under an `en` session, and entirely in
  `es` under `es`.
- The badge appears via `DemoBadge`, and no toggle button remains anywhere on
  the page.
- `npx tsc --noEmit`, `npm run test -- --run`, `npm run i18n:lint`,
  `npm run build` clean. `src/app/api/deck/overview/route.test.ts` will need
  its mock-branch case removed — that is expected, not a red flag.
