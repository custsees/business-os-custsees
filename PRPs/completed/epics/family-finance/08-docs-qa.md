# PRP 08 — Docs + end-to-end QA

> **Status: ✅ IMPLEMENTED** (2026-07-27). Closes the epic.
>
> ### Docs
>
> - **`docs/FINANCES.md` rewritten** around the pipeline. Leads with the
>   characteristic rather than burying it: *"burn and runway reflect the last
>   statement you uploaded, not today"* — the main functional difference from an
>   aggregation app, and the thing a family would otherwise misread the page over.
>   Carries the three representations, the ordinal, the categorization carve-out
>   from append-only, and a **"what leaves this installation"** section an owner
>   can hand to their family: statement contents go to the Anthropic API, persist
>   in the private bucket, Supabase `conversations`, and the Deck's transcripts —
>   and what is NOT stored (full account numbers, raw statement text in
>   `MEMORY_ROOT`, temp PDFs). Every `*_mxn` reference purged except the one
>   sentence explaining the rename.
> - `AGENTS.md`: three new operating-manual rows (ingest a statement, store a
>   memory, check a module), the modules note in setup, and the alpha-gaps entry
>   replacing the stale "aggregates use MXN" line.
> - `README.md`, `docs/MULTI-DEPLOYMENT.md` (`installation_modules` is
>   per-installation data, never in the template).
>
> ### Deck verification — zero code touched, as predicted
>
> `/deck` → Agents shows **Finanzas** with 13 tools and both skills; Aria's card
> reads *"Delega en: assistant, events-scout, finance"*; Skills lists
> `finance-analyst` and `statement-ingestion` both under the `finance` category;
> Crons lists `finance-ingest` and `finance-monthly-memory`.
>
> One thing checked rather than assumed: the 💰 avatar does **not** render in the
> Deck. That is correct — `AgentsView` never referenced `avatar`; it's a chat
> agent-panel feature (PRP 22), and it does render there.
>
> ### QA executed
>
> Most of the script ran incrementally inside PRPs 01–07 (each has its own
> verification block). Run in this pass:
>
> - **Module off**: from a real owner session, `/api/finanzas`,
>   `/documents`, `/export`, `/documents/process` and `/signals` all return
>   **404**; the route redirects to `/board`; the nav hides the entry. (A bearer
>   token gets 403 on the session-only routes — correct, it isn't a session.)
> - **`business` mode**: rail drops to five items with no Documentos, and a deep
>   link to `?view=documentos` falls back to Resumen instead of an empty pane.
> - **Restored to default**: deleting the row returns all six views — absent row
>   = enabled with defaults, as designed.
> - **Privacy sweep**: `MEMORY_ROOT` holds only the pre-existing memory;
>   `DATA_DIR/tmp/finance` empty; zero `object/sign` occurrences in
>   `conversations` or the daemon's transcripts; all finance tables back to zero
>   rows.
> - Full suites: app + daemon typecheck, `npm test -w daemon` 97/97,
>   `npm run build`, `npm run i18n:lint`.
>
> ### Deviations
>
> - **The "Proposed epics" section was removed from `PRPs/README.md`** rather
>   than left with an empty table — an empty table reads as a bug, not as "none".
> - The QA script's items 14, 16 and 17 (monthly rollup, Telegram digest,
>   calendar sync) are **not** ticked: they need real Telegram delivery and the
>   family's real calendar. Listed in the epic README's "needs the owner"
>   section and in `AGENTS.md`'s alpha gaps rather than quietly marked done.

## Goal

Make the epic true on paper and in a browser: rewrite the finance docs around
the statement pipeline, update the operating manual, land example fleet/cron
config for template installations, verify the Deck picked everything up, and
run the full end-to-end QA with real statements — then move the epic folder
to `PRPs/completed/epics/family-finance/`.

## Docs

- **`docs/FINANCES.md` — rewrite** (keep the mirror/operator framing):
  - **Base currency**: that it's configurable per installation
    (`installation_modules.settings.base_currency`), that `*_base` means
    "base currency units" and what the base is set to here, how historical
    snapshots were converted, and — replacing the old "aggregates use MXN"
    line — the fact that MXN is now just the default, not a constant. Purge
    every stale `_mxn` reference from the doc.
  - New data model section: `finance_documents`, new account kinds,
    `is_liability`, liability-aware net worth (+ the honest note that
    pre-epic snapshots are not recomputed).
  - **The three representations** (original PDF / markdown rendition /
    ledger): what each answers, that the markdown is a model rendition rather
    than OCR ground truth, that the PDF stays authoritative and is never
    deleted, and that raw statement text never enters `MEMORY_ROOT`. Do not
    describe ingestion as lossless anywhere in the docs or UI copy.
  - New contract sections: `/api/finanzas/documents*`, `update_document`,
    `import_movements` (dedup semantics, honest counts).
  - The ingestion loop as the agent's operating procedure (statement in →
    summary + movements + memory out), replacing the "teach your agent"
    section's manual-only framing.
  - Module gating: off / `family` / `business` and what each means.
  - **A "what leaves this installation" section** — the honest disclosure:
    statement contents go to the Anthropic API during extraction, persist in
    SDK transcripts on the daemon host, and are readable via `/deck` →
    Sessions (owner/admin). Plus what is *not* stored: full account numbers
    (last four only), and raw statement text never enters `MEMORY_ROOT`.
    An owner handing this to their family should be able to read one section
    and know where their bank data travels.
  - **Categorization rules**: how a merchant gets its category, that the
    model decides once per merchant rather than per statement, that user
    corrections are permanent, and the deliberate append-only carve-out
    (money is immutable; category is mutable classification metadata).
  - **The monthly-cadence characteristic**: PDF ingest means burn and runway
    reflect last month, not today. State it plainly — it's the main
    functional difference from aggregation-based apps.
  - **The insights layer** (PRP 07): what each new number means and how it's
    computed (comparison window, savings rate, upcoming-charge expansion in
    `FINANCE_TZ`, amortization inputs), plus the deliberate split — what is
    a chart, what arrives as a Telegram digest, and what stays a question for
    the agent. Anyone reading a figure on the page should be able to find out
    where it came from.
- **`docs/ARTIFICIAL-BRAIN.md`** — `POST /api/cerebro/memory` write contract
  (done in PRP 04; verify it reads correctly against final behavior).
- **`AGENTS.md`** — operating-manual table rows: upload/ingest statements,
  store a memory; update the finances row; note the modules config in the
  setup section.
- **`README.md`** — finances integration blurb: statements + finance agent.
- **`docs/MULTI-DEPLOYMENT.md`** — one line: `installation_modules` is
  per-installation data (never in the template repo).
- **PRPs bookkeeping**: epic README status → DONE with per-PRP deviation
  notes (the honest ones — what changed while building); move folder to
  `completed/epics/`; update `PRPs/README.md` epic table; PRP 21
  (family-os discovery) gains a line noting the finances area shipped via
  this epic.

## Example config (template installations inherit)

- `daemon/agents.example.json` — `finance` agent entry (PRP 04's shape).
- `daemon/crons.example.json` — `finance-ingest` + `finance-monthly-memory`.
- Both must pass daemon schema validation (`npm test -w daemon`).

## Deck verification (zero code expected)

- `/deck` Library → Agents shows `finance` (avatar/color, 2 skills, scoped
  tools); Skills shows `statement-ingestion` + `finance-analyst` under the
  `finance` category; Crons shows both jobs with last-run status; Map groups
  the finance cluster; Timeline/Sessions attribute ingestion runs to
  `agentId: finance`.
- If any of that does NOT appear, the fix belongs in the data (skill.json
  category, fleet row) — not in deck code. Document whatever was fixed.

## End-to-end QA script (real browser, real statements)

1. Fresh state: module enabled, `family` mode, base currency USD, `finance`
   agent active. Verify by hand that one known MXN expense lands in
   `burn_range_base` converted, not merely relabeled, and that the net-worth
   series has no step discontinuity at the base-currency switchover date.
2. Upload 3 real PDFs on `/finanzas` (bank, credit card, mortgage) at once →
   confirm **one** ingest run fires (not three), watch each document's stage
   indicator advance, read the batch summary → verify ledger rows, balances,
   memories (Neuronas), `MEMORY.md` index, and that imported movements are
   badged and link back to their source document.
3. **Daemon-down degradation**: stop the daemon, upload a PDF → upload still
   succeeds, the row reads "waiting for the processor" rather than spinning,
   and restarting the daemon lets the sweep pick it up with nothing lost.
4. Read each stored markdown against its PDF: transaction table survived as a
   table, and at least one ledger-dropped detail (fee schedule, rate
   disclosure, terms change) is present.
5. Re-upload one → 409 toast; re-process → zero duplicates, and the re-run
   reads stored markdown instead of re-fetching the PDF (check the transcript).
6. Search a phrase that appears only in one statement's body text → that row
   is found with a snippet; "Ver texto" renders it; "abrir PDF" still works.
7. **Privacy sweep** (not just `MEMORY_ROOT`): grep for an account number and a
   transaction description from the test statements across `MEMORY_ROOT`,
   daemon logs, run-bus events, and the `conversations` table. Only the places
   the docs say they can appear should have them. Separately confirm
   `DATA_DIR/tmp` is empty and no signed URL appears in any log.
8. **Category stability**: process two consecutive months from the same bank →
   shared merchants land in the same category, and the second run doesn't
   re-ask the model. Correct one category in the UI, then process a third
   month → the correction held.
9. **Delete path**: delete one processed document → its movements disappear
   (count verified), aggregates update, and the confirmation named the count
   beforehand.
10. **Resilience pass** (the architectural invariants, exercised for real):
    kill the daemon mid-ingestion and confirm the row recovers on its own
    rather than spinning forever; fire the upload trigger and the sweep
    against one pending document and confirm a single run; attempt a direct
    `uploaded → processed` update and confirm rejection; import a statement
    containing two identical same-day charges and confirm **both** land.
11. **Storage really is private**: direct object fetch with an authenticated
    non-service token fails; only the signed URL works.
12. Export the CSV and open it in a spreadsheet.
13. Attach a PDF in `/chat` → file chip → auto-starts → processed.
14. Monthly rollup: manual run → memory + Telegram nudge.
15. Snapshot with mortgage balance → net worth/debt cards correct; the stacked
    net-worth chart shows debts below the axis and its net line matches the
    API at every point.
16. Finance digest (PRP 07): manual run → read the real Telegram message and
    confirm it names category movers, drift/zombie findings, upcoming
    commitments and savings rate from real data.
17. Calendar sync (PRP 07): run twice → zero duplicate events on the real
    calendar.
18. Reconcile one month by hand against the comparison, savings-rate and
    upcoming-commitments numbers.
19. Toggle module off → nav/route/API/tool behavior per PRP 01; toggle on.
20. `business` mode → the `documentos` rail item is gone and debts/investments
    cards don't render; remaining views unchanged.
21. Member role: no `/finanzas`, no `finance` agent in chat, PDF attach
    refused honestly.
22. Every rail view at mobile width and desktop, both themes, both locales.
23. Full suites: `npm run typecheck` (app+daemon), `npm run build`,
    `npm run i18n:lint`, `npm test -w daemon`.

## Acceptance criteria

- Every doc claim above verifiable against the shipped code (no aspirational
  statements — the AGENTS.md "be honest about alpha gaps" rule applies:
  anything not live-verified gets listed there).
- QA script executed with real statements, bugs found → fixed → re-run.
- Epic folder moved to `completed/`, PRPs/README.md updated.
