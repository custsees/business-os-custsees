# PRP 02 — Money math: base currency, liabilities & statement documents

> **Status: ✅ IMPLEMENTED (2026-07-27).** Part of the family-finance epic
> (see `README.md`). Built on PRP 01's `settings.base_currency`; unblocks
> PRP 03.
>
> **Verified live** against the real linked Supabase project:
> - **Currency actually converts, not relabels** — the acceptance criterion
>   that mattered most. A 3,400 MXN expense reads `burn_range_base: 3400`
>   under an MXN base and `194` under a USD base at the live rate
>   (0.057201). A figure that merely changed symbol would have been a failure.
> - **Liabilities**: a `hipoteca` account reports `is_liability: true` from
>   the generated column; a close with 10,000 liquid + 200,000 mortgage gives
>   `liquid_base: 10000`, `debt_total_base: 200000`,
>   `net_worth_base: -190000` — debt subtracts and never counts as liquid.
> - **State machine**: `uploaded → processed` refused (409, actionable
>   message); `processed` without an attempted import refused; the legal path
>   `queued → rendering → extracting → done` walks correctly.
> - **Storage really is private**: the signed URL fetches 200; the same object
>   via the public URL and via a direct authenticated (anon-key) request both
>   return 400.
> - **List route leaks no markdown** (verified on the response body), and FTS
>   finds a statement by a phrase present only in its body text.
> - `recompute_snapshots` re-denominated history and reported
>   `{base_currency: 'USD', recomputed: 1}`; DELETE removed the document and
>   reported its movement count.
> - `npx supabase db push`, `npm run typecheck`, `npm run build`,
>   `npm run i18n:lint` all clean. Test data removed afterwards.
>
> **One real bug found by QA and fixed** (`fix(finance): keep field updates
> when a transition is refused`): rejecting an illegal transition also
> discarded the valid fields sent alongside it, which made the agent loop —
> it saves the period, gets refused for not having imported yet, imports,
> retries, and now fails for a *different* reason because the period was
> thrown away. Field updates now apply while only the premature status is
> refused, with `fields_saved` in the response.
>
> **Deviations from the plan below:**
> - The base-currency migration does **not** convert history. Converting needs
>   the target base from `installation_modules`, which is application state a
>   migration shouldn't reach into (and which the owner may not have set yet).
>   Existing rows are instead labelled `base_currency = 'MXN'` — true at the
>   time — and the conversion runs through the app's `recompute_snapshots`
>   action, so there is exactly ONE implementation of "re-denominate history"
>   rather than one in SQL and a different one in TypeScript.
> - Added a `base_currency` column on `finance_snapshots`, not in the original
>   plan: without it there is no way to tell a stale figure from a correct one
>   after the base changes, and the snapshot list would silently render old-base
>   numbers with today's symbol.
> - `GET` recomputes the latest close from raw balances and exposes it as
>   `summary.latest_close`; the UI reads that instead of the stored columns,
>   for the same reason.

## Goal

Make the money math fit a family: a **configurable base currency** (this
installation wants USD; MXN is hardcoded today), a real balance sheet
(investments, home loan, car loan, with liabilities counted as negatives),
and a first-class home for statements — a private storage bucket, a
`finance_documents` table with a processing status machine, and app API
routes to upload/list/read them. After this PRP a human can upload a PDF and
see it listed as `uploaded`; extraction (PRP 03) turns it `processed`.

> **Why these three ship together** (this is the largest PRP in the epic, on
> purpose): all three rewrite the *same* function — the summary + snapshot
> computation in `src/app/api/finanzas/route.ts`. Changing its base currency
> in one PRP and its liability handling in another means rewriting the money
> math twice and reconciling it twice. One careful pass is less total work
> and materially less risk than two sequential ones.

## Verified ground truth

- **MXN is structural, not cosmetic.** `src/app/api/finanzas/route.ts` carries
  **26** `_mxn` field references and `types/finances.ts` **14** more, and they
  hold MXN-*normalized values*, not labels: `convertToMxn()` multiplies by
  `fx.usd_mxn`, and `burn_range_mxn`/`net_worth_mxn`/`total_mxn`/the chart
  series are all computed in MXN. `FALLBACK_FX = { usd_mxn: 17.47, ... }` is
  hardcoded, `formatCurrency()` defaults to `'MXN'`, and `FinanceCharts.tsx:30`
  hardcodes `$` over MXN math.
  **Therefore: changing only the displayed symbol makes every figure wrong by
  the exchange rate (~17×) while looking entirely plausible.** That is the
  single most dangerous way to do this and must not happen.
- FX already fetches `open.er-api.com/v6/latest/USD` and converts **away** from
  USD into MXN, and snapshots already carry `liquid_usd`/`net_worth_usd`
  (`route.ts:415-417`). USD-as-base therefore *simplifies* the FX path rather
  than complicating it.
- `finance_snapshots` stores raw per-account `balances` jsonb **and** that
  day's `fx` jsonb — which is what makes a correct historical backfill
  possible (below) instead of a discontinuity in the charts.
- `finance_accounts.kind` check constraint:
  `banco|credito|wallet|efectivo|revenue|por_cobrar`
  (`supabase/migrations/20260712010000_finances.sql:14`).
- Net worth math lives server-side in the `/api/finanzas` GET summary +
  snapshot computation; liabilities don't exist yet (a `credito` account's
  balance semantics are undefined — nothing subtracts).
- Upload precedent: `src/app/api/storage/upload/route.ts` — session-auth,
  multipart, 10 MB, images only, **public** bucket `generated-images`,
  `getPublicUrl`. **Not reusable as-is** for statements (public URL = leak).
- Migrations are append-only + idempotent (house rule, `AGENTS.md`).
- Buckets: `generated-images` was created out-of-band (no migration defines
  it). This PRP creates its bucket **in the migration**
  (`insert into storage.buckets ... on conflict do nothing`) so a fresh
  installation gets it from `db push` — verify this works against the linked
  project; if storage DDL via migration proves unsupported, fall back to a
  documented setup step in `docs/FINANCES.md` + a clear API error.

## Design

### Migration — `supabase/migrations/<ts>_finance_documents.sql`

1. **Account kinds**: rebuild the check constraint to add
   `inversion` (investment), `hipoteca` (home loan), `credito_auto` (car
   loan). Add `is_liability boolean generated always as (kind in ('credito','hipoteca','credito_auto')) stored`
   — one source of truth for sign math.
2. **`finance_documents`**:

```sql
create table if not exists finance_documents (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references finance_accounts(id),   -- nullable: agent resolves during extraction
  doc_type text not null default 'estado_cuenta'
    check (doc_type in ('estado_cuenta','inversion','credito','otro')),
  storage_path text not null,
  file_name text not null,
  file_hash text not null,                 -- sha256 of bytes; UNIQUE → re-upload dedup
  period_start date, period_end date,
  opening_balance numeric, closing_balance numeric,
  currency text check (currency in ('MXN','USD','EUR')),
  extracted jsonb,                          -- full extraction payload (summary, rates, fees...)
  -- Markdown rendition of the PDF (see "The three representations" below).
  -- Derived cache: regenerable from storage_path, never authoritative.
  markdown text,
  markdown_generated_at timestamptz,
  status text not null default 'uploaded'
    check (status in ('uploaded','processing','processed','error')),
  error text,
  uploaded_by text not null default 'user', -- 'user' | 'agent' | 'chat'
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (file_hash)
);

-- Full-text search over statement text. Same idiom as
-- 20260726000000_conversations_fts.sql: generated stored column (no backfill
-- step, every future row searchable automatically) + GIN index, 'spanish'
-- config to match the installation's dominant language.
alter table finance_documents
  add column if not exists fts tsvector
  generated always as (to_tsvector('spanish', coalesce(markdown, ''))) stored;

create index if not exists finance_documents_fts_idx
  on finance_documents using gin (fts);
```

3. **Movement provenance**: `alter table finance_movements add column if not
   exists source_document_id uuid references finance_documents(id), add column
   if not exists external_ref text;` + partial unique index on
   `external_ref where external_ref is not null` — the import-dedup key
   (fingerprint = sha256 of `account_id|date|amount|normalized description`,
   computed server-side in PRP 03's `import_movements`).
4. **Bucket**: private `finance-documents` bucket (see ground-truth caveat).
   **"Private" is not a policy** — Supabase Storage policies are separate from
   table RLS, so write them explicitly: no anon access, no authenticated
   read; every read goes through a service-role-issued signed URL. Verify by
   attempting a direct object fetch with an authenticated non-service token
   and confirming it fails.
5. **RLS**: same posture as the other finance tables — select owner/admin,
   writes service-role only.
6. **Masked account identifier**: `finance_accounts.account_last4 text` and
   `finance_documents.account_last4 text`. Makes statement→account matching
   deterministic instead of depending on the agent recognizing an institution
   name. **Store the last four digits only — never the full number**, in
   either column or in `extracted`.

### Base currency (`*_mxn` → `*_base`)

The base currency comes from PRP 01's
`getModuleState('finances').settings.base_currency` (default `'MXN'`, so an
installation that never touches Settings sees no change).

**Every `*_mxn` identifier is renamed to `*_base`** — API response fields,
TypeScript types, and the `finance_snapshots` columns. This is ~40 references
plus a column rename migration, and it is deliberate: a field named
`net_worth_mxn` holding USD is precisely how a real financial bug gets
written six months from now, when someone trusts the name and applies a rate.
In a money module the name has to stay true.

Concretely:

- `convertToMxn(amount, currency, fx)` → `convertToBase(amount, currency, fx, base)`.
- `FinanceFx` stops being MXN-shaped (`{usd_mxn, eur_mxn, eur_usd}`) and
  becomes base-relative: rates keyed by currency against the base, sourced
  from the same USD endpoint. Persisted `fx` on existing snapshot rows keeps
  its old shape — read it through a compatibility helper rather than
  rewriting history's rate records.
- `FALLBACK_FX` becomes base-aware; the hardcoded 17.47 stops being a
  constant that silently means "MXN installation".
- Snapshots keep a **secondary** display figure as today, but it becomes "the
  other currency" rather than hardcoded USD (`liquid_usd`/`net_worth_usd` →
  `liquid_secondary`/`net_worth_secondary`, with the currency named).
- `formatCurrency()`'s `'MXN'` default is removed — callers pass the base
  explicitly. A default here is what let the hardcoding spread; make the
  omission a type error rather than a silently wrong symbol.
- Chart formatters take the base currency instead of hardcoding `$` and MXN.

**Historical backfill (this is the part that silently corrupts charts if
skipped).** Existing snapshot rows hold MXN values. Renaming the column keeps
those numbers, so under a USD base every historical point would read as USD
while actually being MXN — a ~17× step change in the net-worth chart at the
switchover date. The migration must therefore convert stored values using
**each row's own `fx`** (`net_worth_base = net_worth_mxn / fx.usd_mxn` when
switching to USD), not today's rate, so each close stays true to the FX of
its own date. Rows already carrying `net_worth_usd` can use it directly.

Because the base is configurable, this conversion also has to be part of the
Settings change path, not only the migration — changing base currency
re-denominates history. PRP 01 gates that behind a confirm dialog for exactly
this reason.

### The three representations (why `markdown` exists)

Each statement ends up in three forms, deliberately — each answers questions
the others can't:

| Layer | Column / table | Complete? | Queryable? | Answers |
|---|---|---|---|---|
| **Original** | `storage_path` (private bucket) | yes | no | "show me the actual document" / disputes |
| **Markdown** | `markdown` + `fts` | near-complete | full-text | "when did this loan's rate change?", "what was that fee?" — everything the ledger deliberately drops (rate disclosures, fee schedules, minimum-payment terms, rewards balances, notices of terms changes) |
| **Ledger** | `finance_movements` + summary columns | lossy by design | structured/aggregated | burn, runway, net worth, category trends |

Two properties this buys the pipeline (PRP 03 depends on both):

- **Re-runnable extraction.** Reading the PDF is a document-token-heavy pass;
  structuring markdown into transactions is cheap text. With the markdown
  stored, improving category mapping or fixing a mis-parsed principal/interest
  split means re-running against text — no second read of a 20-page PDF.
- **Auditable errors.** When a figure looks wrong you can tell whether the
  model *misread the document* or *mis-structured what it read*. Today those
  two failure modes are indistinguishable.

**Honest caveat — this is not OCR ground truth.** There is no deterministic
PDF parser in this design (no `pdf-parse`, no per-bank templates); the model
reads the PDF and writes the rendition, so the markdown can itself be
imperfect. Consequences, which must be respected everywhere downstream:

- The **PDF stays authoritative and permanently stored** — never delete it
  after conversion, never treat markdown as a replacement.
- `markdown` is a **regenerable derived cache**. Clearing it is safe;
  re-conversion reproduces it. `markdown_generated_at` exists so a future
  model/prompt improvement can identify stale renditions to refresh.
- Do **not** claim losslessness in docs or UI copy. "Searchable rendition of
  the statement" is the truthful framing.

**Privacy boundary**: this text is exactly as sensitive as the PDF. It lives
in `finance_documents` under the same owner/admin RLS, and it must **never**
flow into `MEMORY_ROOT` — only PRP 04's curated summary memory goes there.
Raw statement text in the brain folder would flood the Neuronas graph with
noise and put full account detail somewhere designed to be broadly readable.

### Liabilities in net worth

- Snapshot computation: balances of `is_liability` accounts count **negative**
  toward `net_worth_*` and are excluded from `liquid_*` (they already can't be
  liquid). `por_cobrar` behavior unchanged.
- GET summary gains `debt_total_base` + per-liability-account balances (from
  the latest snapshot) so the UI (PRP 06) can render a debts section.
- **Backward compat note**: existing snapshots stored computed values — do not
  recompute history; the sign rule applies from the next snapshot on.
  Document this honestly in `docs/FINANCES.md`.

### API routes

- `POST /api/finanzas/documents` — multipart upload. Auth: session
  (owner/admin) or Bearer. Validates `application/pdf` (magic bytes, not just
  MIME), ≤15 MB, computes `file_hash`, rejects duplicates with the existing
  row (`409 { existing_id }`), stores at
  `finance-documents/<yyyy>/<uuid>.pdf`, inserts row `status='uploaded'`.
  **Rate-limited** (follow the existing precedent in `src/actions/auth.ts` /
  `src/app/api/chat/transcribe/route.ts`): each upload triggers model work
  downstream, so an unbounded loop is a cost attack, not just a load one.
- `DELETE /api/finanzas/documents/:id` — the **correction path**, currently
  undefined and operationally necessary: a statement that imported wrong needs
  a way back. Deletes the storage object and the row, and hard-deletes the
  movements carrying its `source_document_id`. This does **not** violate the
  append-only rule — those rows were machine-imported from a document now
  being retracted, not human-dictated facts; `is_correction` exists for
  amounts a human asserted. Requires explicit confirmation naming how many
  movements will disappear, and is owner-only (not admin).
- `GET /api/finanzas/documents?status=&account=&q=` — list rows. **Never
  returns `markdown` or `fts`** (a list of 30 statements would be megabytes);
  returns a `has_markdown` boolean instead. `q` runs full-text search over the
  `fts` column (`plainto_tsquery('spanish', q)`, ranked) and returns matching
  rows with a `ts_headline` snippet — this is what makes "which statement had
  that fee?" answerable.
- `GET /api/finanzas/documents/:id` — one row **including `markdown`**. This is
  the cheap re-read path PRP 03's re-runs use instead of fetching the PDF.

### Derived pipeline `stage` (no new schema)

Both read routes return a computed `stage` per document, so the UI (PRP 06)
can show pipeline progress without a status table or an event bus. Every
stage is **inferred from data the pipeline already writes**:

| Stage | Condition |
|---|---|
| `queued` | `status = 'uploaded'` — accepted, nothing started |
| `rendering` | `status = 'processing'` and `markdown is null` |
| `extracting` | `status = 'processing'`, markdown present, `period_start`/`closing_balance` still null |
| `importing` | `status = 'processing'`, period present; movements referencing this document may already exist |
| `done` | `status = 'processed'` |
| `failed` | `status = 'error'` — carry the last stage that completed, so the UI can say *where* it broke |

Also return `imported_count` (count of `finance_movements` with this
`source_document_id`) so the UI can show progress climbing during import.
The **skipped-duplicates** count is not derivable — it exists only in the
`import_movements` response — so PRP 03's agent writes it back under
`extracted.import_result = { imported, skipped_duplicates }` at the end.

**Known limitation, state it in the UI rather than faking it**: the
memory-write step (PRP 04) happens outside this table and is not separately
observable, so it's folded into the transition into `done` rather than shown
as its own stage. Adding a stage column later is possible; inventing a stage
we can't observe is not.
- `GET /api/finanzas/documents/:id/url` — short-lived signed URL
  (`createSignedUrl`, 10 min) for the daemon/UI to fetch the original bytes.
- `PATCH` on `/api/finanzas` POST contract: new action `update_document`
  (`{ id, status?, account?, period_start?, period_end?, opening_balance?,
  closing_balance?, currency?, extracted?, markdown?, error? }`) —
  Bearer/session, used by the extraction agent (PRP 03). Passing `markdown`
  also stamps `markdown_generated_at` server-side (the client never sets that
  timestamp). Account by **name** with the same self-correcting unknown-name
  response the existing actions use.

### Enforce the state machine server-side (do not trust call order)

The ingestion pipeline is **agent-orchestrated**: the model decides which tool
to call when, and the intended sequence lives only in a skill prompt, which is
guidance rather than a constraint. If the agent calls
`update_document({status:'processed'})` before ever calling
`import_movements` — a plausible failure on a confusing statement — the
pipeline reports success, imports nothing, and the UI shows a green "Done."

So `update_document` **validates transitions and rejects illegal ones** with a
descriptive error the agent can act on:

| From | To | Allowed when |
|---|---|---|
| `uploaded` | `processing` | always (the claim, below) |
| `processing` | `processing` | field updates (markdown, summary) — no-op transition |
| `processing` | `processed` | **only if** `period_start`, `period_end`, `closing_balance`, `currency` are all set **and** `extracted.import_result` exists (an import was actually attempted) |
| `processing` | `error` | **only with** a non-empty `error` string |
| `error` / `processed` | `processing` | retry / re-run |
| `uploaded` | `processed` | **never** — rejected |

The point isn't to distrust the model; it's that a pipeline whose correctness
depends on a model following instructions in order needs a guard that turns
misbehavior into a visible error instead of silent data loss.

### Snapshot aggregates are a cache, not truth

`finance_snapshots` stores raw `balances` + `fx` **and** derived
`liquid_*`/`net_worth_*`. Now that base currency is configurable, treat the
derived columns as a **rebuildable cache** and the raw jsonb as canonical:

- Deriving from raw is the canonical computation; the columns are stored for
  query speed.
- Ship a **`recompute_snapshots` maintenance action** that rebuilds every
  derived column from each row's own `balances` + `fx`. The base-currency
  migration is then just its first caller.
- Without this, switching base twice (MXN → USD → MXN) accumulates rounding
  drift in stored values with no way to distinguish a stale cache from a
  correct figure. With it, the operation is repeatable and auditable.
- All routes: `await requireModule('finances')` once PRP 01 lands (add behind
  a tiny shim if 01 hasn't merged yet — do not hard-couple branch order).

## Files

- `supabase/migrations/<ts>_finance_documents.sql` — new.
- `src/app/api/finanzas/documents/route.ts` (+ `[id]/route.ts`,
  `[id]/url/route.ts`) — new.
- `src/app/api/finanzas/route.ts` — `update_document` action, liability-aware
  snapshot/summary math.
- `src/features/finances/types/finances.ts` — `FinanceDocument` type, new
  kinds, `debt_total_base` on the summary, **`*_mxn` → `*_base` across every
  type**.
- `supabase/migrations/<ts>_finance_base_currency.sql` — separate migration
  from the documents one: rename `finance_snapshots.*_mxn` columns to
  `*_base`, rename the `*_usd` pair to `*_secondary`, and backfill converted
  values using each row's own stored `fx`.
- `src/lib/format/currency.ts` — drop the `'MXN'` default so an omitted
  currency is a compile error, not a wrong symbol.
- `src/features/finances/components/FinanceCharts.tsx` — formatters take the
  base currency instead of hardcoding `$`/MXN.
- `src/lib/modules.ts` (PRP 01) — consumed here for `settings.base_currency`.
- `docs/FINANCES.md` — new tables/kinds/contract (full rewrite lands in PRP 07;
  here just keep it truthful).

## Acceptance criteria

- Upload a real PDF via `curl -F` → row `uploaded`, file present in the
  private bucket, public URL 404s, signed URL streams it.
- Re-upload the same bytes → `409` with the existing id.
- Create a `hipoteca` account, snapshot with a balance on it → net worth drops
  by that amount, liquid unchanged, `debt_total_base` present in GET summary.
- **Base currency, the criterion that matters most**: with
  `base_currency: 'USD'`, a known MXN expense (say 3,400 MXN) contributes
  roughly 3,400 ÷ the USD rate to `burn_range_base` — *not* 3,400. Verify one
  figure by hand against the live rate. A number that merely changed its
  symbol is a failed acceptance.
- Zero `installation_modules` rows ⇒ base defaults to MXN ⇒ every figure is
  byte-identical to pre-epic output (regression-test the whole GET payload
  against `main`).
- **Historical continuity**: after switching to USD, the net-worth series has
  no step discontinuity at the switchover date — old closes were converted at
  *their own* stored FX, not today's. Plot it and look; a ~17× cliff is the
  failure this check exists to catch.
- `grep -r "_mxn" src/` returns no application-code hits outside the FX-rate
  key names themselves.
- Non-PDF and >15 MB uploads rejected with honest errors; repeated rapid
  uploads hit the rate limit rather than queueing unbounded model work.
- **Storage is actually private**: a direct object fetch with an authenticated
  non-service token fails; only signed URLs work.
- Deleting a document removes its storage object, its row, and exactly the
  movements it created — verified by count before and after — after a
  confirmation that named that count.
- Markdown round-trip: `update_document` with a `markdown` body persists it,
  stamps `markdown_generated_at`, and the row becomes findable via
  `GET /api/finanzas/documents?q=<a phrase from the text>` with a snippet.
- The list route never includes `markdown`/`fts` in its payload (check the
  response size and shape explicitly — this is a real footgun, not a nicety).
- `GET /api/finanzas/documents/:id` returns the markdown for that one row.
- `stage` is correct at each point of a real ingestion run (watch one
  document transition `queued → rendering → extracting → importing → done`),
  and a document that errors reports the last stage that completed rather
  than a bare "failed".
- **Illegal transitions are rejected**: a direct `uploaded → processed` call,
  and a `processing → processed` call with no `import_result`, both fail with
  a descriptive error and leave the row untouched. Test these explicitly —
  they are the guard that makes the whole pipeline trustworthy.
- `recompute_snapshots` reproduces every derived column exactly from raw
  `balances` + `fx`; running it twice is a no-op, and switching base currency
  MXN → USD → MXN returns the original figures without drift.
- `npx supabase db push` clean on the linked project; typecheck/build clean.

## Verification

1. `db push`, then the curl flows above with a real statement PDF.
2. Confirm RLS: a `member`-role session cannot select `finance_documents`.
3. Regression: existing `/finanzas` page still renders (no UI change yet).
