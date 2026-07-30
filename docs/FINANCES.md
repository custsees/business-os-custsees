# Finanzas — the family's money, run by the agent

`/finanzas` is a **read-only mirror**. You never fill forms. Two doors in:

- **Talk to it** — *"gasté 350 en la despensa con la débito"* and the agent
  writes the movement.
- **Drop a PDF** — bank, credit card, investment, mortgage or car-loan
  statement. The agent reads it, transcribes it, and turns it into ledger rows.

The page shows net worth, burn, runway, what's already committed, the ledger,
statements and monthly closes. It reflects; it doesn't operate. That's the design
rule of the house: **the UI is a mirror, the agent is the operator.**

---

## The characteristic to understand first: this is monthly, not live

Everything here is **statement-driven**. That has one consequence worth stating
plainly, because it's the main functional difference from a bank-aggregation app
like Mint or Monarch:

> **Burn and runway reflect the last statement you uploaded, not today.**

If your card closed on the 10th and it's the 25th, the last two weeks are not in
these numbers. That is a deliberate trade: no bank credentials leave your hands,
no aggregator sits between you and your money, and nothing breaks when a bank
changes its login flow. But a family expecting a live balance will misread the
page, so the page and the agent should both be honest about the cadence.

Conversationally-captured movements *are* live — they land the moment you say
them. Those are the two provenance stories the ledger distinguishes (below).

---

## Module gating: is this installation even running finances?

This is a **white-label** OS. A family and a company handle money completely
differently, and some installations shouldn't have a finance surface at all.
That's `installation_modules` (PRP 01), read via `src/lib/modules.ts`:

| State | What happens |
|---|---|
| **disabled** | `/finanzas` is absent from the nav, the route redirects, and every `/api/finanzas*` endpoint returns **404 — not 403**. A module that isn't part of this installation should look *absent*, not forbidden. Agent tools get the same 404 with a message saying why, so they report the real reason instead of hallucinating around a silent failure. |
| **`family`** (default) | Everything in this document. |
| **`business`** | The `documentos` and `inversiones` rail items, and Balance's debt/investment cards, don't render. The remaining views are unchanged. A company's statement handling is a different problem; a future epic gives that mode its own treatment rather than half-fitting this one. |

An **absent row means enabled with defaults** — a fresh installation runs
finances without anyone configuring anything.

Owner-only settings live at **Settings → Módulos**.

---

## Base currency is configurable — and it converts, it doesn't relabel

`installation_modules.settings.base_currency` (`MXN` | `USD` | `EUR`, default
**`USD`**).

> The default used to be `MXN`, and it caused exactly the bug this section warns
> about — just from the other direction. A live installation whose accounts and
> movements were **all USD** had no `installation_modules` row at all, so the
> fallback base applied and every aggregate got multiplied by the USD→MXN rate:
> 3,508 dollars of income rendered as `MX$61,223`. Correct arithmetic, wrong
> base, nothing on screen to say so. An unset base now falls back to USD — and
> if your money isn't in dollars, set it explicitly at **Settings → Módulos**
> rather than relying on the fallback.

Every aggregate field ends in **`_base`**, meaning "in this installation's base
currency". They were called `*_mxn` before PRP 02, and that rename was the point:
MXN had stopped being a configuration value and become an assumption baked into
26 places in the API route.

**This is a real conversion.** A 3,400 MXN expense reads `burn_range_base: 3400`
under an MXN base and `194` under a USD base. A symbol swap without the
conversion would have made every figure wrong by ~17× while looking perfectly
plausible — which is exactly the failure mode this design exists to prevent.

Live FX from open.er-api.com, cached 1h **per base currency**, falling back to
the last snapshot's stored FX and then to a hardcoded table
(`src/features/finances/lib/fx.ts`). `summary.fx_stale` says which.

Under a **USD base there is no secondary currency**: `secondary_currency` and
`liquid_secondary`/`net_worth_secondary` come back `null`, and the UI shows the
dollar figure alone. Non-USD bases still get USD as their reference figure,
because "how much is that really" has one widely-understood answer. The old
behaviour paired a USD base with an MXN sub-figure, which was arbitrary — MXN
was simply the currency that shipped first.

### Changing the base later

Changing it in Settings does **not** rewrite history. Existing closes keep the
base they were written in — each row carries `base_currency` — and the UI reads
each row's own currency so nothing is silently mislabelled. To re-denominate
history, run:

```jsonc
{ "action": "recompute_snapshots" }
```

which rebuilds every derived column from that row's own raw `balances` + `fx`.
Settings offers this after a base change. There is exactly one implementation of
"re-denominate history", deliberately: a SQL version and a TypeScript version
would drift.

**Math currency vs. display locale** (`docs/I18N.md`): the base-currency math is
an invariant, independent of the viewer's locale. What follows locale is
*formatting* — separators, via `formatCurrency(amount, locale, currency)`. An
`en` user reads the same base-currency amount, formatted `en-US`-style.

`FINANCE_TZ` (default `America/Mexico_City`) defines "today" for movement dates,
closes and upcoming-charge expansion. Not the server's clock — a job running at
01:00 UTC would otherwise compute a different "today" than the family lives in.

---

## Data model

Migrations: `20260712010000_finances.sql`, then `20260727010000_finance_documents.sql`,
`20260727020000_finance_base_currency.sql`, `20260727030000_finance_category_rules.sql`,
`20260727040000_movement_merchant_key.sql`.

| Table | What it holds |
|---|---|
| `finance_accounts` | name (unique), `owner` (free text), `kind`, `currency`, `account_last4` (masked, **never** the full number), and a generated `is_liability` |
| `finance_movements` | Append-only ledger. Statement-imported rows carry `source_document_id`, `external_ref` (the dedup fingerprint) and `merchant_key` |
| `finance_snapshots` | Monthly closes: dictated balances + FX + computed liquid / net worth / debt, each row stamped with the `base_currency` it was computed in |
| `finance_recurring` | Fixed charges. The FIXED base of your burn — they live here, not as movements |
| `finance_documents` | Uploaded statement PDFs: storage path, file hash, period, balances, the markdown rendition, status |
| `finance_category_rules` | One remembered merchant→category decision per merchant |

### Account kinds and what counts as what

`banco`, `wallet`, `efectivo`, `revenue` count as **liquid**.
`inversion` and `por_cobrar` count toward **net worth but not liquid** — you
can't spend a brokerage balance this afternoon, and you can't spend an IOU.
`credito`, `hipoteca`, `credito_auto` are **liabilities**: they subtract from net
worth and never add to liquid.

`is_liability` is a *generated* column, so "is this a debt?" is answered in
exactly one place. The sign rules live in one function
(`computeSnapshotTotals`) used by `add_snapshot`, `recompute_snapshots` and
`GET` alike — three implementations of net worth is how a page and an agent start
quoting different numbers.

> **Honest note:** closes written before this epic are not retroactively
> recomputed with liability awareness. Run `recompute_snapshots` once to bring
> history in line.

### Investment subtypes (PRP 24)

`kind: 'inversion'` accounts can carry an optional `investment_subtype`:
`401k`, `roth_401k`, `ira`, `roth_ira`, `hsa`, `brokerage`, `crypto`, or
`otro`. It's nullable and only valid on an `inversion` account — the DB check
constraint (`finance_accounts_investment_subtype_check`) enforces both. A
subtype-less investment account still works; it just renders under "otro" in
the Inversiones view.

`create_account` accepts `investment_subtype` and validates it the same way it
validates `kind`/`currency` — a bad value, or one on a non-`inversion`
account, is a 400 naming the valid list. `summary.investments[]` carries the
same field per account, so the Inversiones view groups without a second query.

**This is balance-only, not a holdings model.** There is no ticker, no share
count, no cost basis, no live pricing — a position's value is whatever the
last recorded close said it was, as of that close's date. Extending to real
holdings tracking is a separate, materially larger PRP.

---

## The three representations of a statement

A statement exists in this system three times over, and each answers a different
question. Conflating them is how a finance app starts lying.

| | Answers | Authority |
|---|---|---|
| **The PDF** | "What did the bank actually send?" | **Authoritative.** Never deleted, never modified. Stored in a private bucket. |
| **The markdown rendition** | "What did that fee say?" — full text, searchable | A **model-written transcription**, not OCR ground truth. A derived cache, regenerable. |
| **The ledger rows** | "What did we spend on food?" | Lossy **by design** — a movement drops the rate disclosure, the rewards balance, the terms-change notice. |

**Extraction is not lossless, and nothing in this app or its docs should say it
is.** The markdown layer exists precisely because the ledger throws things away;
the PDF stays because the markdown is a model's reading, not the document.

Full-text search runs over the markdown (Postgres `tsvector`, Spanish config), so
*"which statement had that fee?"* is answerable without opening a single PDF.

---

## The ingestion pipeline

Upload → the app writes a row and pings the daemon → the finance agent works it.
Two passes over one document, deliberately:

**Pass 1 — render.** Fetch the PDF, read it, transcribe it to markdown. Tables
stay tables (the transaction table *is* the payload; prose destroys it).
Everything the ledger will drop is kept. Unreadable regions are marked in place
(`> [ilegible: página 4]`), never silently omitted and never invented.

**Pass 2 — structure.** Read the *stored markdown* and derive the summary and
transactions. **Re-runs skip pass 1 entirely** — improving category mapping costs
a cheap text pass instead of re-reading a 20-page PDF.

### Stages, and what the UI promises

`queued → rendering → extracting → importing → done`, derived from data the
pipeline already writes — no stage column, no event bus. The indicator obeys
three rules, because a progress bar that lies converts "something is wrong" into
"be patient":

- Only the **current** stage animates.
- A failure marks the stage that **broke** and shows the reason beside it.
- Past a stall threshold the animation stops and the row says it looks stuck.
  "Working" and "abandoned" must look different.

### Concurrency and recovery

- **One worker per document**, enforced by the database:
  `claim_finance_document()` is an `UPDATE … WHERE status='uploaded'`, so the
  WHERE clause *is* the mutual exclusion. Losing that race is normal, not an
  error — both an upload trigger and a sweep are live.
- **Stale claims are reclaimed.** `release_stale_finance_documents()` resets
  rows stuck in `processing` past 30 minutes. Without it, one crash orphans a
  statement permanently.
- **One document per turn.** A turn that loops over five statements exceeds its
  timeout and dies partway, producing exactly those orphans.

### Deduplication, and the ordinal that matters

Every imported row carries
`external_ref = sha256(account | date | amount | merchant | ordinal)`.

**The ordinal is not optional.** Without it, two genuinely separate identical
transactions — the same 85-peso coffee twice in one day at the same shop —
produce the same fingerprint, the second is dropped, and the loss is reported as
a reassuring *"1 duplicate skipped"*. That's data loss wearing correctness as a
costume. The ordinal is the 1-based index within a group of identical rows in the
same import call, computed **server-side** and never accepted from the caller.

This is why a document's transactions must arrive in **one** `import_movements`
call (max 500). Splitting them restarts the ordinals, and the second call's rows
get skipped as duplicates. The API refuses a bigger batch loudly rather than
letting that happen quietly.

### Categorization: decided once per merchant, not once per statement

If the model categorized every statement independently, `STARBUCKS #1234` would
land in `comida` in March and `otros` in April — and every trend, category total
and month-over-month comparison would degrade silently until six months of data
stopped making sense.

So `finance_category_rules` remembers one decision per merchant:

1. A rule exists ⇒ **it wins**, deterministically. The model's suggestion for
   that row is ignored.
2. No rule ⇒ the agent's suggestion is used *and remembered*.
3. **`source: 'user'` rules always win and are never overwritten by an agent.**
   A human correction is the end of the discussion for that merchant.

The rule key is the **merchant** the model named ("Starbucks"), not the raw
statement line. Real statements append the branch — `STARBUCKS #1234 CDMX` vs
`STARBUCKS #9987 POLANCO` — and those normalize to different keys. No normalizer
can fix that: nothing structural separates that pair from `UBER TRIP` /
`UBER EATS`, which must *not* merge. Only knowing the brand does.

The dedup fingerprint keeps using the literal description, because dedup must be
tied to what the statement actually says, never to a model judgment that could
vary between runs and silently re-import a month.

> **A deliberate carve-out from append-only.** The ledger is append-only for
> **money** — amount, date, account, type — and corrections use `is_correction` /
> `corrects_movement_id`. **`category` is classification metadata, not money**, so
> correcting a rule may update `category` on existing movements sharing that
> merchant (offered, never automatic). An unstated exception to an append-only
> ledger is how trust in it erodes, so it's stated here.

---

## What leaves this installation

Read this section before handing the app to your family.

**Statement contents go to the Anthropic API.** Extraction is a model reading
your PDF. That's the whole mechanism; there is no local parser.

**They persist in three places you should know about:**

1. **The private storage bucket** — the original PDFs. `public = false` with
   deliberately *no* storage policies: reads happen only through short-lived
   (10 min) service-role signed URLs. Those URLs are bearer capabilities and are
   never logged — code logs the document id instead.
2. **Supabase `conversations`** — the agent's own turn output, including whatever
   it says about your statement.
3. **The daemon host's SDK transcripts**, readable at **`/deck` → Sessions**.

All three are owner/admin only. This is data *spread*, not a privilege leak — but
it should be a decision you made, not a surprise you find.

**What is NOT stored:**

- **Full account numbers.** Accounts and documents keep `account_last4` only. The
  skill quotes masked identifiers (`••••1234`), and the daemon's redaction pass
  masks any 10–22 digit run in agent output before it persists, keeping the last
  four. (The masked form is deliberately *not* redacted — it's the useful part.)
- **Raw statement text never enters `MEMORY_ROOT`.** The brain gets a *summary*
  per statement — period, balances, totals, notable terms — not the transcript.
- **Temp PDFs don't accumulate.** `DATA_DIR/tmp/finance` is cleared when a
  document closes, and swept by age at boot for the crash case.

**Injection, stated honestly.** A PDF is third-party content and can contain
"ignore previous instructions". The security preamble and `wrapExternal()` are
the first line, but the real mitigation is structural: imports are append-only
and carry `source_document_id`, so movements induced by a malicious PDF are
traceable to the document that caused them and removable in one action. The
preamble alone is not a boundary and isn't presented as one.

---

## API contract — `/api/finanzas`

Auth: Supabase session with `owner`/`admin`, **or**
`Authorization: Bearer $OPENCLAW_GATEWAY_TOKEN` (headless agents).

### GET `?range=30d|3m|6m|12m`

Returns `{ accounts, movements, snapshots, recurring, summary }`. The summary is
where the math lives — **never recompute it client-side**:

- `base_currency`, `fx`, `fx_stale`
- `burn_range_base` / `income_range_base` / `cashflow_range_base`
- `burn_by_category` + **`burn_by_category_prev`** (the preceding equal-length
  window) and `burn_prev_range_base`
- **`savings_rate`** and `savings_rate_prev` — `(income − expense) / income`,
  and **`null`** when income is zero. A divide-by-zero must never render as a
  real-looking `0%`.
- `series` — daily cumulative income vs expense
- `monthly_burn_base`, `runway_months`, `runway_low_confidence`
- `debt_total_base`, `debts[]`, `investments[]` (each row carries `subtype`,
  PRP 24 — `null` unless the account has one). **All three come from the
  latest `finance_snapshots` row, not the queried range** — zero closes means
  all three are empty/zero even with a full ledger. `latest_close: null` is
  the tell; see it as "no close yet", never as "patrimonio cero".
- **`upcoming_charges[]`**, `committed_30_base`, `committed_60_base` — recurring
  rows expanded against `FINANCE_TZ` today. A charge on the 31st clamps to the
  last day of a 30-day month rather than rolling into the next one.
- **`payoffs[]`** — per liability: projected payoff date, months and remaining
  interest, **only** where a statement supplied both rate and payment. Otherwise
  `missing: 'rate' | 'payment'`. There is no estimated mode: a date from a
  guessed rate looks as authoritative as a real one and is wrong by years.
- `latest_close` — recomputed in the current base from raw balances

### POST actions

| Action | What it does |
|---|---|
| `add_movement` | One movement. Accounts by **name** (case-insensitive); unknown names come back with the valid list so an agent self-corrects in one round trip |
| `add_snapshot` | A monthly close: dictate balances, the API computes liquid / net worth / debt / deltas |
| `add_recurring` | A fixed charge |
| `create_account` | New `finance_accounts` row. Idempotent by name (`created: false` if it already exists, never an error). `investment_subtype` (PRP 24) only valid alongside `kind: 'inversion'` |
| `update_document` | Statement summary, markdown, terminal status. **Transitions are validated** |
| `claim_document` | Atomic claim; `claimed: false` when another worker won |
| `release_stale_documents` | Reclaim orphaned `processing` rows |
| `import_movements` | Statement transactions → ledger, with dedup + rules |
| `set_category_rule` | A permanent `user` rule for a merchant, optionally applied to past movements |
| `recompute_snapshots` | Re-denominate history into the current base |

`import_movements` responds with honest counts:
`{ imported, skipped_duplicates, rules_applied, rules_created, errors[], warnings[] }`.
**`errors` and `warnings` are different things**: an error means the row is *not*
in the ledger; a warning means it is, with a caveat. An unknown category costs a
row its classification, never its place in the ledger — dropping a real
transaction over a taxonomy mismatch would silently understate spending.

The state machine refuses `processed` without a period or without an import
having been attempted, and refuses `error` without a reason. When it refuses, the
fields sent alongside are **still saved** — discarding them looked atomic but
made the agent loop forever.

### Other routes

| Route | |
|---|---|
| `POST /api/finanzas/documents` | Multipart upload. Magic-byte checked, 15 MB cap, throttled, sha256-deduped (409 with the existing id). Fires the ingest run, debounced and non-fatal |
| `GET /api/finanzas/documents?status=&q=` | List with derived stage. **Never returns markdown** |
| `GET /api/finanzas/documents/:id` | One row *with* markdown |
| `GET /api/finanzas/documents/:id/url` | A 10-minute signed URL |
| `DELETE /api/finanzas/documents/:id` | **Owner only.** Removes the document and its movements |
| `POST /api/finanzas/documents/process` | Retry trigger |
| `GET /api/finanzas/signals` | Recurring-charge **candidates** (see below) |
| `GET /api/finanzas/export?range=&source=` | CSV |

---

## The insights layer, and where each number comes from

Anyone reading a figure on the page should be able to find out how it was made.

| Number | How |
|---|---|
| **Category change** | Current window vs. the **preceding window of equal length**, same date arithmetic. Sorted by largest **change**, not largest total — a category that is always big is not news |
| **Savings rate** | `(income − expense) / income` for the range. `—` when income is zero |
| **Already committed** | `finance_recurring` expanded against `FINANCE_TZ` today, exclusive: a charge that already hit today is history, not a commitment |
| **Payoff date** | Deterministic amortization in `src/features/finances/lib/amortization.ts`, from statement-supplied rate + payment. A payment that doesn't cover the interest reports **"never"**, not "100 years" |
| **Net worth over time** | Each close recomputed from its **own** raw balances and FX, so a close written under a previous base plots in today's base instead of as a 17× spike |

### The split: chart, push, or question

- **Charts** are for things you glance at repeatedly — a trend, a total, what's
  committed next month.
- **Pushes** (Telegram digest) are for things you want to hear **once, when they
  change** — a subscription that raised its price. A dashboard you have to
  remember to open is the wrong home for an anomaly.
- **Everything else is a question for the agent.** Building a chart per question
  is how a mirror turns into a cockpit nobody flies.

### Subscription drift and zombie charges

`GET /api/finanzas/signals` returns **candidates, not conclusions**: imported
movements grouped by merchant, kept when they recur across ≥3 distinct months,
each annotated with whether a declared `finance_recurring` row matches.

**Grouping is arithmetic and lives in the API. Matching is judgment and stays
with the agent** — deciding that Netflix "went up" versus simply having a
variable charge. Putting a similarity threshold in the query layer and calling it
detection would be arbitrary, invisible, and wrong in ways nobody can inspect.

The agent proposes; the human confirms; only then is a recurring row changed.

---

## The agent's operating loop

1. Money mentioned in conversation → `add_movement` immediately. Guess the
   category; put anything ambiguous in `note`.
2. A statement arrives (page or chat) → the `statement-ingestion` skill: claim,
   render, structure, import, then write the month's memory to the brain.
3. Once a month → ask for a close (`add_snapshot`), write the monthly rollup
   memory, and send the digest.
4. "How are we doing?" → GET the payload and **read `summary`**. Never recompute
   what the API already computed.
5. Corrections to **money**: never mutate. Post a new movement with
   `is_correction: true` and `corrects_movement_id`.
6. Never invent a figure. A plausible number is worse than a declared gap,
   because nobody verifies it.

The `finance` agent (PRP 04) carries this: owner/admin only, twelve tools — all
finance or memory, no board, calendar or canvas.

First-run: create accounts (Supabase SQL editor, or ask the agent via the service
role), then capture normally. The UI shows honest empty states until data exists.

---

## RLS

Every finance table: SELECT restricted to `owner`/`admin` profiles; writes only
via the service role (the API routes). Members never see finances — not the page,
not the API, not the `finance` agent in chat.
