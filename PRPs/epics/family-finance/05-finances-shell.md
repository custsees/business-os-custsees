# PRP 05 — `/finanzas` shell: rail navigation for web + mobile

> **Status: PROPOSED.** Part of the family-finance epic (see `README.md`).
> Independent of PRPs 01–04 (pure IA/layout work on existing data), but
> **must land before PRP 06** so the new sections mount into an existing
> structure instead of being built into a long scroll and then restructured.

## Goal

Restructure `/finanzas` from one long scroll into a **rail-navigated surface**
— the same organization the Command Deck uses — so the page stays legible as
this epic adds Documentos and Balance to it. Zero new data, zero API changes:
this PRP moves existing UI into views and adds navigation around them.

## Why now (the honest trigger)

The page has already outgrown its structure, before this epic:

- `/finanzas/cobros` exists as a sibling route
  (`src/app/(main)/finanzas/cobros/page.tsx` → `CobrosPage`, 125 lines) whose
  only entry point is a link buried at `FinancesPage.tsx:96`. It's invisible
  from `NAV_LINKS` (which has a single `/finanzas` entry,
  `SidebarNav.tsx:41`). That's an IA gap patched with an ad-hoc link.
- `FinancesPage.tsx` is 378 lines carrying summary cards, charts, movements,
  snapshots and recurring charges in one scroll.
- PRP 06 adds two more substantial sections (Documentos with dropzone +
  status list + search + modal; Deudas e inversiones). Without this PRP the
  page lands well past 600 lines and a scroll nobody reads to the bottom of.

## Verified ground truth

- **The pattern exists and is proven**: `src/features/deck/components/DeckShell.tsx`.
  - Responsive rail with **no drawer state** — `DeckShell.tsx:155`:
    `flex shrink-0 gap-1 overflow-x-auto border-b … md:w-44 md:flex-col
    md:overflow-y-auto md:border-b-0 md:border-r`. Horizontally scrollable
    strip on mobile, vertical rail on desktop, pure CSS. No overlay, no
    z-index handling, no open/close state to synchronize.
  - Rail items scale their own type/icon per breakpoint (`DeckShell.tsx:97-100`:
    `text-sm md:text-xs`, `size-5 md:size-[15px]`).
  - View state rides a **URL param**, not component state
    (`?view=<id>` + `router.replace(..., { scroll: false })`,
    `DeckShell.tsx:71-77`), with an `ALL_VIEWS` set validating the param and
    falling back to the default view. Views stay linkable and refresh-safe.
  - Content pane: `<main className="min-h-0 flex-1 overflow-y-auto p-3 md:p-4">`.
- **The rail is NOT a shared component** — it's inline markup in `DeckShell`.
  This PRP **copies the pattern**; it does **not** extract a shared
  `<Rail>` abstraction. Two consumers with different headers don't justify
  one, and a premature abstraction here would have to be unwound the first
  time either shell needs something the other doesn't.
- Nav/permissions: one `NAV_LINKS` entry (`SidebarNav.tsx:41`); route gating
  in `src/lib/permissions.ts` (PRP 06 opens `/finanzas` to admin — orthogonal).
- i18n: every string via next-intl (`src/messages/{es,en}.json`), and the
  Deck's own `deck.rail.*` namespace is the shape to mirror.

## Design

### Views (six, flat — no collapsible group)

| View | Content | Source |
|---|---|---|
| `resumen` (default) | Net worth, liquid, burn, runway, income-vs-expense curve — the "how am I doing" glance | existing `FinancesPage` summary cards + `FinanceCharts` |
| `movimientos` | The ledger, filterable/searchable | existing movements section |
| `documentos` | Statements: dropzone, status list, search | **PRP 06** mounts here (empty-state placeholder until then) |
| `balance` | Accounts with balances, debts, investments, plus **cobros** | existing accounts UI + `CobrosPage` folded in + **PRP 06**'s debts/investments cards |
| `cierres` | Monthly snapshots | existing snapshots section |
| `recurrentes` | Fixed charges / subscriptions | existing recurring section |

Six flat items needs no grouping — the Deck runs nine before it introduces one
collapsible group. Revisit only if the list grows past ~8.

### Structure

- `FinancesShell.tsx` — header (title + range selector, which is currently
  page-level and stays global across views) + rail + `<main>` content pane,
  copying `DeckShell`'s responsive classes verbatim.
- Each view becomes its own component under
  `src/features/finances/components/views/`, extracted from today's
  `FinancesPage.tsx` **with no behavior change** — this is a move, not a
  rewrite. `FinancesPage.tsx` shrinks to composing the shell.
- View state: `?view=<id>` on `/finanzas`, validated against an `ALL_VIEWS`
  set, defaulting to `resumen`. `useFinances()` stays mounted at the shell
  level so switching views never refetches.

### Retiring `/finanzas/cobros`

Fold `CobrosPage`'s content into the `balance` view. Keep the route alive as a
**redirect** to `/finanzas?view=balance` (someone may have it bookmarked) and
delete the ad-hoc link at `FinancesPage.tsx:96`. Do not delete `CobrosPage`'s
logic — move it.

### Explicitly out of scope

- No new data, endpoints, or Supabase changes.
- No visual redesign of the sections themselves — they move as-is. Cosmetic
  polish is a separate concern from this restructure and would make the diff
  impossible to review.
- No shared `<Rail>` component extraction (see ground truth).

## Files

- `src/features/finances/components/FinancesShell.tsx` — new.
- `src/features/finances/components/views/{ResumenView,MovimientosView,DocumentosView,BalanceView,CierresView,RecurrentesView}.tsx`
  — new, extracted from existing code.
- `src/features/finances/components/FinancesPage.tsx` — shrinks to composition.
- `src/features/finances/components/CobrosPage.tsx` — content moves into
  `BalanceView`; file removed from `index.ts` exports.
- `src/app/(main)/finanzas/cobros/page.tsx` — becomes a redirect.
- `src/features/finances/types/finances.ts` — `FinanceViewId` union.
- `src/messages/{es,en}.json` — `finances.rail.*` namespace.

## Acceptance criteria

- All six views render, and every section that exists on `/finanzas` today is
  reachable in exactly one of them — nothing lost in the move (diff the
  pre/post page section by section).
- `?view=` deep-links work: loading `/finanzas?view=cierres` directly opens
  that view; refresh preserves it; an invalid value falls back to `resumen`
  without an error.
- Switching views does **not** refetch `/api/finanzas` (verify in the network
  tab — the hook lives at shell level).
- Mobile (≤768px): the rail is a horizontal scrollable strip, all six items
  reachable by scrolling, no layout shift or horizontal overflow on `body`.
  Desktop: vertical rail beside the content.
- `/finanzas/cobros` redirects to `/finanzas?view=balance`; the buried link is
  gone; cobros functionality works identically inside the balance view.
- Both themes, both locales; `npm run i18n:lint`, `npm run typecheck`,
  `npm run build` clean.

## Verification

1. Side-by-side against `main`: enumerate every section on today's page and
   locate each in the new shell. Any section that can't be found is a bug.
2. Browser QA at mobile width and desktop, both themes, both locales.
3. Deep-link + refresh + invalid-param behavior for all six views.
4. Regression: the range selector still applies across every view, and
   `/finanzas` remains gated per `permissions.ts`.
