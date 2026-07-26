# PRP 06 — Family finances UI + chat PDF uploads

> **Status: PROPOSED.** Part of the family-finance epic (see `README.md`).
> Depends on PRP 02 (documents API) and **PRP 05 (the shell)** — the sections
> below mount as views in the rail, they are not appended to a scroll. Best
> QA'd after PRP 03 so the pipeline is live.

## Goal

The two human doors into the pipeline: (1) `/finanzas` grows a **Documentos**
section (dropzone, batch upload, per-document status) plus a **Deudas e
inversiones** view of the family balance sheet, rendered mode-aware
(`family` vs `business` vs disabled); (2) the **chat composer accepts PDFs**,
so handing the agent a statement conversationally "just works". The page
stays a mirror — the agent stays the operator.

## Verified ground truth

- `/finanzas` UI: `src/features/finances/` — `FinancesPage.tsx`,
  `FinanceCharts.tsx`, `useFinances.ts` hook (GET `/api/finanzas`),
  empty-state idiom, `InfoTip`. Route is owner-only in `permissions.ts`
  **but** RLS + API accept admin — align: open the route to
  `['owner','admin']` (matches `docs/FINANCES.md`'s stated posture).
- Chat composer: `src/features/chat/components/ChatPanel.tsx` (~1179–1341) —
  file input `accept="image/*..."`, paste handler, pending-previews strip,
  uploads to `/api/storage/upload` (images → public bucket), sends URLs in
  `imageUrl`. The daemon downloads attachments through `validateUrl`
  (`daemon/media.ts`).
- Mode: `getModuleState('finances').mode` from PRP 01; `useModules()` hook
  client-side.
- Toasts + modals exist (`ToastProvider`/`Modal`, PRP 15) — use them, no
  `window.confirm`/silent failures.

## Design

### `/finanzas` — the `documentos` view

PRP 05 already created this view as an empty-state placeholder in the rail;
this PRP fills it in. It is **not** a new section appended to a scroll.

- `DocumentosView.tsx` (replacing 05's placeholder): dropzone (click + drag;
  mobile = file picker)
  posting to `POST /api/finanzas/documents`; list of documents with status
  chips (`uploaded/processing/processed/error`), period, account, closing
  balance; error rows show the reason; row click → signed-URL open in new tab.
- Poll while any row is `uploaded|processing` (same lightweight interval
  idiom the app already uses for chat status; no realtime subscription
  needed for v1).
- **Search box** over statement text (`?q=` on the list route, PRP 02):
  matching rows render with their `ts_headline` snippet. This is the
  user-facing payoff of the stored markdown — "which statement had that fee?"
  answered without opening any PDF.
- **"Ver texto"** on a processed row opens the stored markdown in a `Modal`
  (PRP 15) — read-only, monospace, scrollable. Label it as a rendition of the
  statement, not the statement itself, and keep "abrir PDF" alongside it so
  the authoritative original is always one click away.
- "Procesar ahora": a **retry**, not the main path — uploads auto-start now
  (PRP 03). Keep it for stuck/failed rows; it re-fires the same
  `POST /schedule/finance-ingest/run` trigger from the page. It no longer
  deep-links into chat, which moved the user off the page they were watching.
- Duplicate upload (409) → toast citing the existing document, not an error.
- **Delete** on a document row (owner only, PRP 02's route): a `Modal`
  confirmation stating exactly how many movements will be removed with it,
  by number. This is the recovery path when a statement imports wrong — a
  destructive action that must never be one unguarded click.

#### Pipeline progress per document

Each in-flight document renders its stage as a compact step indicator, driven
entirely by PRP 02's derived `stage` field — no new schema, no event bus:

```
Queued  →  Rendering  →  Extracting  →  Importing  →  Done
   ✓           ✓             ●
```

Rules that keep it honest:

- The **current** stage gets a live/animated treatment; completed stages a
  check; future stages stay inert. Never animate a stage that isn't running.
- During `importing`, show the climbing `imported_count`; on completion show
  the final `imported` / `skipped_duplicates` pair from
  `extracted.import_result`. Do not display a skipped count before it exists.
- On `failed`, mark the stage that **broke** (PRP 02 carries the last
  completed stage) and show the error text beside it. "Failed" with no
  location is the state users file bugs about.
- The memory-write step is deliberately absent — it isn't observable from
  this table (PRP 02). Don't render a step we can't actually track.
- Because upload now auto-starts ingestion (PRP 03), `queued` should be brief.
  If a document sits in `queued` beyond a threshold, say so plainly
  ("esperando al procesador") rather than spinning forever — that's the
  daemon-down case and the user should be able to tell.
- Same for a **stalled `processing` row**: past the stale threshold, stop
  animating and say it looks stuck, with the retry affordance right there.
  PRP 03's sweep will reclaim it, but the user should never watch an
  indefinite spinner and guess. "Working" and "abandoned" must look
  different — that distinction is the whole reason the indicator exists.

#### Batch completion summary

When a batch finishes, a summary states what actually changed: how many
statements processed, movements imported, duplicates skipped, and which
accounts were touched — with anything that errored called out by name rather
than folded into a success message. This is the answer to "did it work?" and
it's also the bridge to the ledger changing underneath the user.

### Provenance in the ledger (`movimientos` view)

An import silently changes net worth, category totals and the curve. Movements
already carry `source_document_id` (PRP 02), so surface it:

- Statement-imported movements render a small badge distinguishing them from
  conversationally-captured ones. Two different trust stories — one the user
  dictated, one a model read off a PDF — and they should be visually
  separable when a number looks wrong.
- The badge links back to its source document (its row in the `documentos`
  view), so "where did this come from?" is one click, and from there the
  original PDF is one more.
- A filter for "solo importados / solo capturados" on the movements list.
- **Category correction** (the human half of PRP 03's rules): editing a
  movement's category writes a `source: 'user'` rule for that merchant and
  offers to apply it to past movements of the same merchant. User rules are
  permanent — the agent never overwrites them — so one correction fixes the
  merchant forever rather than one row. Say that in the confirmation copy;
  a user who thinks they're fixing a single row will re-fix it monthly.
- **Export**: a CSV download of movements (respecting the current range and
  filters) plus accounts. Financial records with no export is lock-in on the
  family's own data, and it's the cheapest trust-builder in the epic. Small
  route + button.

This is the "why did my numbers change?" path. It is deliberately provenance
only — a per-import balance delta was considered and deferred; it needs a
before/after snapshot concept that doesn't exist and would be guesswork.

### `/finanzas` — deudas e inversiones (inside the `balance` view)

PRP 05's `balance` view already holds accounts and the folded-in cobros; this
PRP adds the debts/investments cards to it.

- New summary cards from PRP 02's `debt_total_base` + latest-snapshot
  per-account balances: liabilities (hipoteca/credito_auto/credito, negative,
  with per-account rows) and investments (`inversion` accounts). Net-worth
  card now honestly = liquid + investments + por_cobrar − debts.
- **No new charts here.** Net worth over time belongs to PRP 07, which renders
  it as a stacked area — shipping a simple line here would only get rebuilt.

### Mode-aware rendering

- `family` (default): everything above.
- `business`: the `documentos` view is hidden from the rail and the
  debts/investments cards don't render — the reserved variant shows the
  pre-epic surface (still rail-navigated, since PRP 05 is mode-independent);
  a future epic gives it its own treatment.
- Disabled: PRP 01 already redirects server-side; no client work.

### Chat PDF attachments

- Composer accepts `application/pdf` (extension fallback for odd MIME):
  extend the file input + paste/drop guards in `ChatPanel.tsx`.
- **PDFs do NOT go to the public image bucket.** Branch by type: images →
  existing `/api/storage/upload`; PDFs → `POST /api/finanzas/documents`
  (`uploaded_by: 'chat'`). The sent message carries a note with the document
  id/filename (message metadata, rendered as a small file chip via the
  existing `fileAttachments` render path) so the agent turn can say "procesa
  el documento que acabo de subir" and the ingestion skill finds it via
  `list_finance_documents`.
- Members: the documents route is owner/admin — a member attaching a PDF gets
  an honest toast (finances are never member-visible).
- Pending-attachment previews reuse the image-strip UI with a file icon.

### i18n

New namespaces: `finances.documents`, `finances.debts` (siblings of PRP 05's
`finances.rail`), plus composer additions under `chat.composer`. Both locales,
`npm run i18n:lint` clean.

## Files

- `src/features/finances/components/views/DocumentosView.tsx` — replaces PRP
  05's placeholder; `views/BalanceView.tsx` — gains the debts/investments
  cards; `FinancesShell.tsx` — hide the `documentos` rail item in `business`
  mode; `views/MovimientosView.tsx` — provenance badges + filter; new
  `useFinanceDocuments.ts` hook (polling + derived-stage consumption);
  `PipelineStages.tsx` — the step indicator.
  (`FinanceCharts.tsx` is untouched here — PRP 07 owns the new charts.)
- `src/lib/permissions.ts` — `/finanzas: ['owner','admin']`.
- `src/features/chat/components/ChatPanel.tsx` — PDF accept + branch upload.
- `src/messages/{es,en}.json`.

## Acceptance criteria

- Drag a PDF onto `/finanzas` → it starts within seconds (no cron wait), and
  the stage indicator visibly advances through rendering → extracting →
  importing → done, with the imported count climbing during import.
- A failed document names the stage it broke at and shows the error text; a
  document stuck in `queued` past the threshold says it's waiting for the
  processor rather than spinning indefinitely.
- Dropping several PDFs at once shows per-document progress and ends with one
  batch summary naming imported/skipped counts and any failures by name.
- Statement-imported movements are badged and distinguishable from
  conversationally-captured ones; the badge links to the source document; the
  imported/captured filter works.
- Correcting a movement's category creates a user rule, and the **next**
  statement containing that merchant categorizes it correctly without being
  asked again.
- Deleting a document warns with the exact movement count and removes exactly
  those movements.
- CSV export downloads and opens cleanly in a spreadsheet, honoring the
  active range and filters.
- Searching a phrase that appears only in one statement's body text returns
  that row with a highlighted snippet; "Ver texto" opens the rendition and
  "abrir PDF" still opens the original.
- Debts/investments cards match the latest snapshot's math; net worth equals
  the API's number (no client-side recomputation).
- In `business` mode the `documentos` rail item is absent and the
  debts/investments cards don't render; the remaining views are unchanged.
- Attach a PDF in chat → lands as a document row (`uploaded_by: 'chat'`), a
  file chip renders on the message, and asking the agent to process it works
  end-to-end. Images in chat are untouched (regression).
- Mobile: dropzone degrades to a tap-to-pick button; documents list is
  scrollable; both themes.
- typecheck / build / i18n:lint clean.

## Verification

1. Browser QA (both locales, both themes, mobile width): upload flows,
   status transitions live-polled, duplicate toast, member-role behavior.
2. Chat regression: image attach, paste, voice untouched.
3. `/finanzas` as admin role now loads (route change).
