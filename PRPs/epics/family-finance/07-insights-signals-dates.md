# PRP 07 — Insights, signals & dates

> **Status: ✅ IMPLEMENTED** (2026-07-27), with **one item deferred** — see
> "Calendar sync" below. Part of the family-finance epic (see `README.md`).
>
> ### Every new number reconciled against hand computation
>
> Seeded a two-window dataset and checked the API against arithmetic done on
> paper first:
>
> | Figure | By hand | API |
> |---|---|---|
> | burn / prev | 21,000 / 19,000 | 21,000 / 19,000 |
> | income / prev | 40,000 / 30,000 | 40,000 / 30,000 |
> | savings rate / prev | 0.4750 / 0.3667 | 0.4750 / 0.3667 |
> | committed 30d | 18,000 + 299 = 18,299 | 18,299 |
> | committed 60d | + 18,000 + 14,200 + 299 = 50,798 | 50,798 |
>
> - **The month-length trap is live-verified**: a charge on the **31st** landed
>   on `2026-09-30`, not a rolled-over October 1st.
> - **The annual renewal appears exactly once** in the window (`2026-09-03`).
> - **Sorted by largest change**: Comida `+$2,000 (+200%)` renders above
>   Vivienda, which is 6× larger but didn't move.
> - **Savings rate with zero income returns `null`**, rendered `—`. Never `0%`.
> - **Payoff matches an independent amortization exactly**: 1,000,000 at 10.75%
>   paying 12,000/mo → **154 payments, 846,741 total interest**, both figures
>   identical to a separately-written loop.
> - **A statement with no rate reports `missing: 'rate'`** and the card says so
>   rather than projecting from a guess.
> - **Signals produce both cases**: Netflix over 4 months `139 → 169` with
>   `declared_as` set (drift), and a stable 450 charge over 4 months with
>   `declared_as: null` (zombie).
> - Net-worth stacked area renders with debts below the axis; annualized
>   subscriptions total `216,000 + 3,588 + 14,200 = 233,788/yr`.
> - `npm test -w daemon` 97/97 (12 new pure-function tests), both typechecks,
>   build, `i18n:lint`. All QA data removed.
>
> ### The two tests worth reading
>
> Both cover failures that produce *plausible wrong answers* rather than errors:
>
> - **"un cargo el día 31 NO se desborda al mes siguiente"** — `new Date(2026,
>   3, 31)` is May 1st. The charge silently moves months and the 30-day total is
>   wrong by a rent payment.
> - **"un pago que no cubre el interés se reporta como *nunca*"** — iterating to
>   a cap would answer "100 years", which is technically bounded and tells the
>   family entirely the wrong story.
>
> ### Deferred: calendar sync (item 9)
>
> Built as an **example cron only**, deliberately not registered in this
> installation's `crons.json`.
>
> The mechanism exists: the pen's `--task-id` reaches
> `extendedProperties.private.mc_task_id`, so a `fin:<recurring_id>:<yyyy-mm>`
> key can be written and read back. The job's prompt spells out the
> query-then-create procedure, including "if you cannot read the existing keys,
> create nothing and report it".
>
> It is not enabled because the PRP's own acceptance is *"running the job twice
> creates zero duplicate events"*, and verifying that means writing real events
> into the family's actual Google Calendar — and a failed test leaves duplicates
> behind in a place a person looks every day. That needs one supervised run by
> the owner, not an unattended one from here. Enabling it is a one-line copy
> from `crons.example.json` once that run is clean.
>
> One caveat to check in that run: `mc_task_id` is read back as `taskId` by the
> calendar mirror, so a `fin:` key will appear there. It should be inert (the
> `task_calendar_links` index is written by a different path), but confirm
> nothing renders it as a broken task link.
>
> ### Other deviations
>
> - **Savings rate is a 5th KPI card**, so the grid is `md:grid-cols-5`.
> - **Payoff reads rates from `extracted` under several key names** — the
>   canonical English ones plus the Spanish ones the ingestion skill emits
>   today. A rate under an unexpected key reads as *absent*, which is the safe
>   direction: it produces "the statement didn't say" rather than a projection
>   from the wrong number.
> - **`finance-analyst` gained the drift/zombie procedure and
>   `query_finance_signals`**, rather than a new skill: it's the same analytical
>   job, and a second finance-reading skill would just have to be equipped
>   everywhere the first one already is.

## Goal

Today's `/finanzas` answers *"what happened in the last 30 days?"* — four KPI
cards, one cumulative income-vs-expense curve, and two proportional-bar lists.
Every number is backward-looking and single-period. A family's real questions
are **"is this normal?"** (comparison) and **"what's coming?"** (forecast).
This PRP adds that layer, and splits it deliberately between what earns pixels
and what gets pushed to Telegram.

## The split (the governing decision of this PRP)

The house rule is *the UI is a mirror, the agent is the operator*. Applied
here:

- **Pixels** go to things you'd **glance at repeatedly** — a trend, a total,
  what's committed next month. These live in PRP 05's views.
- **Pushes** go to things you want to **hear about once**, when they change —
  a subscription that raised its price, a charge nobody recognizes. These ride
  the existing cron + Telegram delivery (PRP 14's topic routing). A dashboard
  you have to remember to open is the wrong home for an anomaly.
- **Neither** goes to one-off curiosities ("why was March high?"). That's a
  question for the finance agent, which already has `query_finances` and, after
  PRP 03, the statement text. Building a chart per question is how a mirror
  turns into a cockpit nobody flies.

## Verified ground truth

- Today's visual vocabulary: 4 KPI cards + `IncomeExpenseCurve`
  (`FinanceCharts.tsx`, the only recharts chart) + `CategoryBars`/`IncomeBars`
  (`FinancesPage.tsx:257`/`:281` — plain CSS proportional bars, not recharts).
- `FinanceSummary` (`src/features/finances/types/finances.ts:117`) already
  computes `burn_by_category`, `income_by_source`, `series`,
  `monthly_burn_mxn`, `runway_months`, `recurring_monthly_mxn` — extend it
  rather than adding a parallel endpoint.
- `finance_recurring` has `periodicity` (`mensual|anual`), `charge_day`,
  `charge_month` — enough for an upcoming-charges calculation **today**, no
  new data needed.
- `finance_snapshots` holds per-account balances + `net_worth_mxn` per close —
  a net-worth time series already exists in the payload and is simply never
  charted.
- `FINANCE_TZ` (default `America/Mexico_City`) defines "today" for finance
  dates — upcoming-charge math must use it, not the server's clock.
- Calendar: writes go through `integrations/calendar/agent-event.py`
  (`AGENTS.md` — *never* write to Google directly). Recurring calendar writes
  need an idempotency convention; **verify at implementation time** whether
  the pen exposes a private-property flag (the `mc_task_id` pattern) or
  whether a title convention is the available mechanism.
- recharts is already a dependency; the Deck's heatmap lives in
  `src/features/deck/components/timeline/TimelineView.tsx` if a calendar-style
  density view is ever wanted (deferred below).

## Design — what gets pixels

Each lands in a PRP 05 view; none needs a new route.

### 1. Month-over-month category comparison (`movimientos` view)

`CategoryBars` gains a delta: each category shows current-period spend, the
prior equal-length period, and the change (absolute + %). Sorted by **largest
change**, not largest total — the mover is the story, and a category that is
always big is not news.

Server: `FinanceSummary` gains `burn_by_category_prev` (same shape, preceding
window of equal length) and `burn_prev_range_base`. Reuse the existing range
math; do not introduce a second date-window implementation.

### 2. Upcoming commitments (`resumen` view)

A compact strip: total already committed in the next 30 and 60 days, from
active `finance_recurring` rows expanded against `FINANCE_TZ` "today"
(monthly rows by `charge_day`; annual rows by `charge_month` + `charge_day`),
plus loan/card due dates when a statement supplied one. Lists the individual
charges under the total.

Server: `upcoming_charges: { date, name, amount_base, currency, amount,
account?, source: 'recurring' | 'statement' }[]` on the summary, capped at
90 days.

### 3. Net worth over time (`balance` view)

A stacked area from `finance_snapshots`: liquid, investments (`inversion`),
receivables (`por_cobrar`), and debts as a **negative** band, with the net
line on top. Pure rendering — the data is already in the payload.

> **Moved here from PRP 06 on purpose.** PRP 06 originally carried a simple
> net-worth line; it's removed there so this PRP owns the chart outright
> rather than shipping a line and then rebuilding it stacked.

### 4. Subscriptions (`recurrentes` view)

The recurring list gains: **annualized** cost per row alongside monthly,
sorted by annual cost descending, plus a total-per-year headline. "$14/mo"
doesn't land; "$168/yr" does. Annual rows show their next charge date.

### 5. Savings rate (KPI card, `resumen`)

`(income − expense) / income` for the range, plus the prior period for
comparison. One number that summarizes the rest. Renders `—` (not `0%`) when
income is zero for the range — a divide-by-zero must never display as a real
figure.

### 6. Debt payoff projection (card in `balance`)

For each liability account with a statement-supplied rate, balance and
payment: projected payoff date and total remaining interest. Deterministic
amortization, so it belongs in code, not in the model:
`src/features/finances/lib/amortization.ts`, a pure function with unit tests,
computed server-side so the UI and the agent quote the same number.

Renders only when the inputs exist; shows an honest "falta la tasa en el
estado de cuenta" rather than guessing a rate.

## Design — what gets pushed

### 7. Subscription drift + zombie charges (agent + digest)

Two related signals, split by whether the work is mechanical or judgment:

- **Mechanical (app side)** — `GET /api/finanzas/signals` returns
  *candidates*: statement-imported movements grouped by normalized
  description with ≥3 occurrences across distinct months and similar amounts,
  each annotated with whether it matches an active `finance_recurring` row
  (by normalized name + charge-day proximity + amount tolerance). Pure
  grouping, deterministic, testable.
- **Judgment (agent side)** — the finance agent reads those candidates and
  decides what to say: *drift* when a matched row's observed amount exceeds
  its declared `amount` beyond tolerance ("Netflix subió de $139 a $169"),
  *zombie* when an unmatched group looks like a subscription nobody declared.
  It proposes; the human confirms; only then does it update the
  `finance_recurring` row or add one.

Fuzzy matching is judgment work and stays with the agent. Grouping is
arithmetic and stays in the API. Do not put a similarity threshold in the
database layer and call it detection.

### 8. Monthly finance digest (cron → Telegram)

`daemon/crons.json` job `finance-digest`, `agentId: finance`: month close
summary — income vs burn vs prior month, savings rate, the three biggest
category movers, drift/zombie findings, upcoming commitments for the coming
month, and any payoff milestone. Delivered per PRP 14's destination config.

This is the highest-value deliverable in the PRP and the cheapest: it reuses
the cron scheduler, the Telegram channel, and the agent, and it reaches the
family where they already are.

## Design — dates

### 9. Finance dates on the real calendar (agent, via the pen)

**No bespoke finance-calendar widget.** A monthly cron has the finance agent
write upcoming charge days, loan/card due dates and annual renewals into the
household's actual Google Calendar through
`integrations/calendar/agent-event.py` — the same "one pen, one mirror" rule
every other calendar write follows. The family already looks at that
calendar; a second one inside `/finanzas` would be a place to forget things.

Idempotency is the whole risk here: the job runs monthly and must not
duplicate events. Establish one stable key per charge
(`<recurring_id>:<yyyy-mm>`) and carry it in the pen's private-property
mechanism if available, a title convention if not. **A dry run that creates
duplicates is a failed acceptance, not a cosmetic bug.**

## Deliberately deferred (with reasons — easy to promote later)

| Idea | Why not now |
|---|---|
| Budget vs. actual, savings goals | No budget concept exists in the schema at all — a real data addition, not a rendering change. Let a few months of real statement data inform what a budget should look like here before designing one. |
| Per-owner ("who spends what") breakdown | Data exists (`finance_accounts.owner`) but it's **free text**, so grouping is fragile until it's normalized. Cheap to add once it is. |
| Spending heatmap by day-of-month | Genuinely interesting (payday/rent rhythm) but it's a curiosity, not a glance — the agent answers it. `TimelineView` is the pattern if it's ever promoted. |
| Top merchants | Needs statement description quality proven in production first (PRP 03). Revisit after real data. |
| Currency exposure split | Only matters at meaningful non-MXN balances; add when this installation has them. |

## Files

- `src/app/api/finanzas/route.ts` — summary gains
  `burn_by_category_prev`, `burn_prev_range_base`, `upcoming_charges`,
  `savings_rate` + prior, and payoff fields per liability account.
- `src/app/api/finanzas/signals/route.ts` — new (mechanical candidates).
- `src/features/finances/lib/amortization.ts` — new, pure + unit-tested.
- `src/features/finances/lib/upcoming.ts` — new, pure + unit-tested
  (`FINANCE_TZ`-aware charge expansion, month-length edge cases).
- `src/features/finances/components/FinanceCharts.tsx` — net-worth stacked area.
- `src/features/finances/components/views/{ResumenView,MovimientosView,BalanceView,RecurrentesView}.tsx`
  — mount the above.
- `src/features/finances/types/finances.ts` — summary + signal types.
- `daemon/skills/finance-analyst/SKILL.md` — drift/zombie judgment procedure;
  `skill.json` gains a `query_finance_signals` tool.
- `daemon/src/agent/tools/finance-docs.ts` — `query_finance_signals`.
- `daemon/crons.example.json` — `finance-digest` + `finance-calendar-sync`.
- `src/messages/{es,en}.json` — `finances.insights.*`.

## Acceptance criteria

- Category comparison sorts by largest **change** and the deltas reconcile
  against manually summed movements for both windows.
- Upcoming commitments match a hand-computed list for a month containing a
  31st-day charge in a 30-day month and an annual renewal (the two edge cases
  that break naive implementations), computed in `FINANCE_TZ`.
- Net-worth stacked area renders from real snapshots with debts below the
  axis; the net line equals the API's `net_worth_mxn` at every point.
- Savings rate shows `—` with zero income, never `0%` or `NaN`.
- Payoff projection matches an independent amortization calculation for one
  real loan statement, and renders the honest "missing rate" state otherwise.
- Drift: change a `finance_recurring` amount to differ from the imported
  statement charge → the digest names it with both figures. Zombie: a
  3-month repeating charge with no recurring row → surfaced.
- **The digest is a real Telegram message** in the configured destination
  containing every section above, from a real month of data.
- Calendar sync: running the job twice creates **zero duplicate events**.
- typecheck / build / i18n:lint / `npm test -w daemon` clean, including the
  new pure-function unit tests.

## Verification

1. Compute one month by hand from the raw movements and reconcile every new
   number against it — comparison, savings rate, upcoming total.
2. Run the digest cron manually and read the actual Telegram message.
3. Run the calendar job twice; diff the calendar.
4. Browser QA of the four touched views, both themes and locales, mobile.
