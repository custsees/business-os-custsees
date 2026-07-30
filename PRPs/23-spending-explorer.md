# PRP 23 — Spending explorer: calendar periods, a category table, and real filters

> **Status: ✅ IMPLEMENTED (2026-07-27).** All six phases landed on
> `feat/spending-explorer`. Verified: `npm run typecheck`, `npm run build`,
> `npm run i18n:lint` clean, `npm test -w daemon` 118/118 (20 new period tests),
> and the live API answering `?year=2026` / `?year=2025` / `?year=2026&month=7`
> with the coverage and prior-period semantics below.
>
> **Deviations from the plan, all deliberate:**
> - **Phase 3 shipped with phase 1**, not separately: the account filter has to
>   run inside the same aggregate pass, so splitting them would have meant
>   writing the pass twice.
> - **`spending_by_year` is a new summary field** the plan didn't call for. The
>   year-over-year bars need per-year totals across the WHOLE ledger, and the
>   period query is bounded to two windows — asking it for "2026 vs 2025" would
>   have returned empty years that draw as years with no spending.
> - The account filter matches **either side** of a movement. Matching only
>   `account_id` would empty out any card's view, since a card payment lives on
>   the checking account with the card as counterparty.
> - The **CSV filename carries the resolved window** (`2026-01-01_2026-07-27`)
>   rather than the period label: two exports of "2026" taken months apart cover
>   different data, and one would overwrite the other in Downloads.
>
> **Still pending, not code:** the 28 card/savings statements were uploaded with
> this work and are draining through the ingest chain at ~4 min each. Until they
> finish, this screen still shows the pre-ingestion picture it was designed to
> explain.
>
> Written from the owner's ask, with a screenshot of Chase's "2026 spending" /
> "2026 spending by category" pair: *"we need something like this… check if we
> have something and if we can filter by different things."*
>
> **Locked decisions** (owner, 2026-07-27 — the three questions at the bottom
> of this file):
> 1. **The three-figure outflow band**, not Chase's spending-only headline.
>    Spending / debt payments / transfers, side by side, never summed.
> 2. **Ingest the card statements.** The 28 missing PDFs (Chase cards ••••3008,
>    ••••3232, ••••5909 and savings ••••3066, seven months each) are being
>    ingested alongside this work. Every "on today's data" figure below is a
>    **pre-ingestion** measurement and is expected to change — the shape of the
>    problem it documents is what matters, not the amounts.
> 3. **Default period**: `/finanzas` keeps rolling 30 days; the new `gastos`
>    view defaults to the **calendar year**.

## Goal

A **spending view** that answers "where did my money go this year, and how does
that compare to last year" — the question Chase's screen answers — plus a
filter model that lets the same data be sliced by period, account, category and
provenance instead of only by a rolling window.

---

## Read this part first: on today's data this screen is one grey wedge

Before designing anything, I ran the real numbers. They change the design, so
they go at the top rather than in an appendix.

| | 2025 (from Dec 16) | 2026 (to Jul 13) |
|---|---|---|
| `gasto` total | **$28.71** | **$3,183.98** |
| `pago_deuda` total | $4,822.70 | **$53,819.04** |
| `gasto` rows | 2 | 28 |

And the 2026 category split:

| category | amount | % |
|---|---|---|
| `otros` | 2,832.89 | **89.0%** |
| `inversiones` | 204.00 | 6.4% |
| `suscripciones` | 132.93 | 4.2% |
| `educacion` | 14.16 | 0.4% |

The `otros` bucket, itemized, is Xoom remittances (1,458.89 + 350 + 200), ATM
withdrawals (500 + 100), Venmo and Zelle. **There is not one grocery, restaurant
or gas transaction in the entire ledger.**

The reason is structural, not a categorization bug: **only the checking-account
statements have been ingested.** Checking sees *payments to the cards*
($53,819 of `pago_deuda`); the individual purchases live on the **card**
statements, which is exactly where Chase's screen gets Groceries / Shopping /
Food & drink from. Building the screen doesn't create that data.

**Three consequences that are design inputs, not caveats:**

1. **The view is worth building, and it is worth building now** — but its value
   is gated on ingesting the card statements (Chase ••••3232 / ••••5909 /
   ••••7154, Amex, Citi, PayPal). That is an ingestion run, not code. This PRP
   should ship with that stated on the empty/thin state, so the screen tells
   the owner *why* it looks empty instead of implying they spent $3k this year.
2. **A year-over-year bar chart is currently a lie.** 2025 holds 15 days of
   data. Rendering `2025: $28.71` beside `2026: $3,183.98` reads as a 110×
   increase in spending. Chase gets away with the same chart because it has
   complete years. We must label partial periods as partial (Chase does this,
   in small type: *"Spent so far"*) and refuse to draw a comparison bar for a
   period whose coverage we can't vouch for — see "Period coverage" below.
3. **`otros` at 89% is a finding the screen should surface, not smooth over.**
   A pie chart whose biggest slice is "other" is a chart that has failed. The
   category table gets an explicit "uncategorized" treatment with a link into
   those movements, because the fix (a category rule per merchant) already
   exists and is one click away.

---

## What already exists (verified against the code)

- **Category aggregation is already computed server-side.**
  `burn_by_category` and `income_by_source` (`CategoryTotal[] = {category,
  total_base, count}`) come out of a single pass over the range's movements in
  [route.ts:332-361](src/app/api/finanzas/route.ts#L332-L361). **`burn_by_category_prev`
  already exists too** (PRP 07) — the preceding equal-length window, for
  "is this normal".
- **They are already rendered**, as horizontal bars: `CategoryBars` /
  `IncomeBars` in [ResumenView.tsx:75-84](src/features/finances/components/views/ResumenView.tsx#L75-L84).
  No table, no percentages, no sort, no donut, no drill-down.
- **Per-category colors and labels exist**:
  [financeColors.ts](src/features/finances/lib/financeColors.ts) (`categoryColor`,
  `incomeColor`) and [financeCategoryLabels.ts](src/features/finances/lib/financeCategoryLabels.ts).
  Categories are **free text, not an enum** — `categoryLabel` falls back to the
  raw value on purpose, so any new view must tolerate a category it has never
  seen.
- **recharts is already in use** with a house idiom:
  [FinanceCharts.tsx](src/features/finances/components/FinanceCharts.tsx)
  (`IncomeExpenseCurve`, `NetWorthChart` — `ResponsiveContainer` + `AreaChart`,
  themed tooltips). No `PieChart` or `BarChart` yet.
- **The rail is one entry per view**: `FINANCE_VIEWS` in
  [finances.ts:248-257](src/features/finances/types/finances.ts#L248-L257) —
  adding a view is one entry here + one i18n string per locale + a rail icon.
- **Movement-level correction already works**: the `set_category_rule` action
  writes a permanent per-merchant rule and can backfill the past
  ([MovimientosView.tsx:84-115](src/features/finances/components/views/MovimientosView.tsx#L84-L115)).
  The drill-down should reuse this modal, not reinvent it.

### The honest answer to "can we filter by different things": barely

| Filter | Where | Notes |
|---|---|---|
| **Rolling range** 30d / 3m / 6m / 12m | Global, `?range=` — [route.ts:219-222](src/app/api/finanzas/route.ts#L219-L222) | Always **N days back from today**. There is no way to ask for "2026", "June", or an arbitrary window. |
| **Source** all / imported / captured | Client-side only, inside Movimientos ([MovimientosView.tsx:46-50](src/features/finances/components/views/MovimientosView.tsx#L46-L50)) | Filters an already-fetched array. |
| Export honors both | `?range=&source=` — [export/route.ts](src/app/api/finanzas/export/route.ts) | Same two axes. |

**Not filterable at all today:** account, category, movement type, merchant,
amount, free text, or any calendar-aligned period. That is the actual gap
behind the ask — the Chase screen is a *period* view first and a *category*
view second, and we have neither axis.

---

## Design

### 1. Periods become first-class (the enabling change)

`?range=30d|3m|6m|12m` stays (nothing that reads it breaks), and the GET gains
an alternative, mutually exclusive pair:

```
GET /api/finanzas?from=2026-01-01&to=2026-12-31
```

Rules, all enforced server-side:

- `from`/`to` are inclusive `YYYY-MM-DD`, interpreted in `FINANCE_TZ`.
- If both are present they win over `range`; `days` in the response becomes the
  real span so `series` and `monthly_burn_base` stay coherent.
- `to` in the future is clamped to today. **A period that hasn't finished must
  not silently divide by its full length** — that is how a monthly burn rate
  gets understated by 3× on the 10th of the month.
- The previous-window comparison (`*_prev`) uses **the preceding period of the
  same kind**: the prior calendar year for a year, the prior calendar month for
  a month, and the preceding N days for a rolling window. A calendar year
  compared against "the 365 days before it" is a different number than "last
  year", and the label says one thing while the math does the other.

Client-side, a `FinancePeriod` discriminated union replaces the bare
`FinanceRange` in `useFinances`:

```ts
type FinancePeriod =
  | { kind: 'rolling'; range: FinanceRange }      // today's behaviour, still the default
  | { kind: 'year'; year: number }
  | { kind: 'month'; year: number; month: number } // 1-12
  | { kind: 'custom'; from: string; to: string }
```

`useFinances` serializes it to query params; the URL carries it
(`?view=gastos&period=year:2026`) so a period is linkable and survives reload.

### 2. Period coverage — the guard against the 2025-vs-2026 lie

The API returns, per period it reports on:

```ts
coverage: {
  first_movement: string | null   // earliest movement date in the WHOLE ledger
  period_start: string            // the period's own start
  covered_from: string            // max(period_start, first_movement)
  partial: boolean                // covered_from > period_start || period_end > today
  covered_days: number
  period_days: number
}
```

The UI **must** use it:

- A partial period gets Chase's own treatment: the headline number is labelled
  *"spent so far"* (`gastosSpentSoFar`), not *"2026 spending"* flat.
- A comparison bar for a period with `covered_days / period_days < 0.5` renders
  **hatched with a "partial data" note**, never as a plain solid bar. With the
  current ledger, 2025 (15 of 365 days = 4%) triggers this.
- The average-spending reference line Chase draws is computed **only over
  periods that aren't partial**. With one full period or fewer, the line is
  omitted rather than drawn through a single point.

### 3. What counts as "spending" — the headline decision

**`gasto` only.** Not `pago_deuda`, not `transferencia`, not `prestamo`.

The reasoning is visible in this household's own numbers: including
`pago_deuda` would make 2026 "spending" $57,003 and the donut would be 94% one
slice called "debt payment", which tells the owner nothing they don't already
know. Worse, it double-counts: when the card statements land, a $1,500 payment
to Chase ••••7154 *and* the $1,500 of groceries and gas it paid for would both
be in the total.

But the money is real and hiding it is its own distortion, so the view carries
a **second, separate band above the donut**:

```
2026        Spending $3,183.98      Debt payments $53,819.04      Transfers $1,151.84
```

Three figures, three different kinds of outflow, never summed into one. The
band is where the owner learns that 94% of what left the account went to debt —
which is the actual story of this ledger and is invisible in Chase's design.

### 4. The category table

Columns: **Category · Amount · % of total · Movements · vs. prior period**.

- Sortable by category (alpha) or amount (default, descending) — the two Chase
  offers. Sort lives in component state; no URL round-trip.
- `%` is of the **spending** total only (the band above holds the rest), and is
  computed from unrounded values then rounded for display, so the column can be
  off from 100% by a point rather than being forced to add up. A percentage
  column silently normalized to exactly 100 hides that a category is missing.
- **vs. prior period** reuses `burn_by_category_prev` — already computed. A
  category present now and absent before shows "new", not "+∞%".
- **Uncategorized (`otros`) renders last regardless of sort, with its own
  treatment**: the amount, the count, and a "categorize these" action that
  deep-links into the drill-down. When it is over a third of the total, an
  inline note says the totals below it aren't yet meaningful. (Today: 89%.)
- Every row is a link into the drill-down (Chase's `>` chevron).

### 5. The donut

`PieChart` + `Pie innerRadius` from recharts, colors from the existing
`categoryColor`, total in the middle, same themed-tooltip idiom as
`IncomeExpenseCurve`. Slices below 2% collapse into a single "rest" wedge that
the table (which never collapses anything) itemizes — a donut with fourteen
1% slivers is decoration.

**Accessibility/parity rule:** the donut renders **nothing the table doesn't**.
It's a second view of one dataset, so the table is the source of truth and the
donut is `aria-hidden` with the table as its text alternative.

### 6. The year-over-year bars

`BarChart`, one bar per calendar year present in the ledger, plus the dashed
average line — Chase's left panel. Clicking a bar sets the period to that year.
Subject to the coverage rules in §2.

### 7. Drill-down and the filter bar

Clicking a category (or the chart) opens the movements for **that category in
that period**, reusing `MovementsList` and the existing `CategoryRuleModal`, so
correcting a category from here writes the same permanent merchant rule.

The filter bar sits above the view and is the thing the owner asked about:

| Filter | Applies | Where enforced |
|---|---|---|
| **Period** (rolling / year / month / custom) | everything | server (`from`/`to`) |
| **Account** (multi) | movements + all aggregates | server — needs `account_id` filtering in the aggregate pass |
| **Category** (multi) | table + drill-down | client |
| **Type** (`gasto`/`ingreso`/`pago_deuda`/…) | drill-down only | client |
| **Source** (imported / captured) | drill-down | client — reuse the existing control |
| **Text** (merchant/note contains) | drill-down | client |

Account has to be server-side because the aggregates are computed there; the
rest operate on the already-fetched movement array, same as the source filter
does today. **The filter state lives in the URL**, so "spending on groceries in
2026 on the Amex" is a link the owner can send or bookmark.

Export (`/api/finanzas/export`) accepts the same params, so whatever is on
screen is what comes out of the CSV. An export that silently ignores the
filters produces a file that doesn't match the screen it was exported from.

---

## Phases

| # | What | Main files |
|---|---|---|
| 1 | **Period model, server** — `from`/`to`, clamping, kind-aware prior period, `coverage`. Keep `range` working. | `src/app/api/finanzas/route.ts`, `src/features/finances/lib/period.ts` (new, pure + unit-tested), `types/finances.ts` |
| 2 | **Period model, client** — `FinancePeriod`, `useFinances` serialization, URL round-trip, period picker component. | `hooks/useFinances.ts`, `components/PeriodPicker.tsx` (new), `FinancesShell.tsx` |
| 3 | **Account filter server-side** — `?accounts=id,id` applied to the aggregate pass and the movement list. | `src/app/api/finanzas/route.ts` |
| 4 | **The view** — `gastos` in `FINANCE_VIEWS` + rail; outflow band; category table with sort/%/delta; uncategorized treatment. | `types/finances.ts`, `FinancesShell.tsx`, `components/views/GastosView.tsx` (new) |
| 5 | **Charts** — donut + year-over-year bars with the coverage rules. | `components/FinanceCharts.tsx` |
| 6 | **Drill-down + filter bar + export params + i18n** both locales. | `GastosView.tsx`, `MovimientosView.tsx` (extract `MovementsList` usage), `export/route.ts`, `src/messages/{es,en}.json` |

Phases 1-3 are the plumbing and are independently useful (a calendar-year
`/finanzas` is already better than only rolling windows). 4-6 are the screen.

## Acceptance

1. `GET /api/finanzas?from=2026-01-01&to=2026-12-31` returns spending
   aggregates for calendar 2026 with `coverage.partial === true` and
   `covered_days` reflecting Jan 1 → today, **not** 365.
2. Asking for a **year** returns `burn_by_category_prev` for calendar **2025**,
   not "the 365 days before Jan 1 2026".
3. `to` in the future is clamped; `monthly_burn_base` for a month period on the
   10th is computed over 10 days, not 30.
4. The 2025 bar renders hatched with a partial-data note (15/365 days), and the
   average line does not render (fewer than two complete periods).
5. The category table's `%` column is computed from the spending total only,
   and `otros` renders last with its count and a categorize action.
6. The outflow band shows spending, debt payments and transfers as three
   figures, never summed. On today's data: `3,183.98 / 53,819.04 / 1,151.84`.
7. Clicking a category opens its movements for that period; correcting one from
   there writes the same merchant rule the Movimientos modal writes, and the
   table reflects it after a refetch.
8. Filter state round-trips through the URL, and the CSV export of a filtered
   view contains exactly the rows on screen.
9. Empty/thin state names the reason: *"only checking-account statements have
   been imported; card statements hold the purchases."*
10. `npm run typecheck`, `npm run build`, `npm run i18n:lint`, `npm test -w daemon` clean.

## Non-goals

- **Budgets / targets per category.** Chase's screen doesn't have them either,
  and "you're over on groceries" needs a budget model this app has no place for
  yet.
- **Re-deriving categories.** The `otros` problem is fixed by ingesting card
  statements and by merchant rules — both existing mechanisms.
- **Copying Chase's category taxonomy.** Ours (`comida`, `despensa`,
  `transporte`, `vivienda`…) is bilingual and already wired to colors and to
  the agent's import. Mapping it to Chase's English buckets would be a
  translation layer with nothing behind it.
- **Income by source getting the same treatment.** Same shapes, and it can
  follow — but income here is one employer and this screen is about spending.

## Decisions the owner made (all three, 2026-07-27)

1. **The outflow band** (§3) — three figures, never summed. The alternative was
   Chase's literal design, spending only, debt payments nowhere on the screen.
   With 94% of this household's outflow being debt payment, that would have been
   a very pretty and very misleading page.
2. **Ingest the card statements** — yes. All 28 were on disk and are being
   ingested with this PRP. This is what turns the view from a description of
   $3,184 into a description of the household's actual spending, and it is why
   §"one grey wedge" is written as a *measurement of a moment*, not a permanent
   property of the data.
3. **Default period** — 30d stays the default of `/finanzas`; the `gastos` view
   defaults to the calendar year.
