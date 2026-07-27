# Epic: Family Finance — statement-driven household finances

> **Status: ✅ DONE (2026-07-27).** All eight PRPs implemented, QA'd against a
> live Supabase project and a real browser, and merged to `main` as PRs #2-#9.
> Written from the owner's ask:
> make `/finanzas` fit a family — upload PDF statements from bank accounts,
> investments, home loans, car loans, etc.; a dedicated finance agent processes
> them into the ledger AND into brain memories so finances are trackable across
> months and years; the module must be enable/disable-able per installation
> (another family may want it; a company would handle finances differently);
> the Deck picks up the new agent/skills/crons.

Today `/finanzas` is a read-only mirror fed by conversational capture ("I spent
350 on groceries") — great for day-to-day, blind to everything that arrives as
a **PDF statement**: bank accounts, investment accounts, mortgage and car-loan
statements. This epic adds the missing half: **documents in → structured data +
memory out**, operated by a dedicated finance agent, gated by a new generic
per-installation module system.

## Locked decisions (agreed with the owner, 2026-07-26)

| Decision | Choice |
|---|---|
| Extraction depth | **Both**: each statement produces (a) a structured document record with period + balances, (b) individual transactions imported as `finance_movements` with dedup, and (c) a markdown memory for the brain (`MEMORY_ROOT`). |
| Statement text | Each PDF is also **rendered to markdown and persisted** on the document row (full-text indexed), as a middle layer between the opaque original and the deliberately-lossy ledger. Makes extraction re-runnable and auditable, and keeps what the ledger drops (rate disclosures, fee schedules, terms changes) searchable. It is a **model rendition, not OCR ground truth** — the PDF stays authoritative and is never deleted. Rationale + the three-layer table live in PRP 02. |
| Enable/disable | **Generic modules config** — a per-installation Supabase table gating nav + routes + APIs for any surface. Finances is the first consumer, with modes `family` / `business` / disabled. Family mode is built in this epic; business mode is a reserved value with a documented sketch, not built. |
| Upload surfaces | **`/finanzas` page + `/chat`** — a dropzone/documents view on the page (batch upload, processing status) AND PDF attachments in the chat composer. Telegram PDF forwarding is deferred (documented as a follow-up). |
| Ingestion feedback | Uploads **auto-start** processing (the app fires the daemon's existing `POST /schedule/finance-ingest/run`; the cron sweep demotes to a safety net), and each document shows a derived pipeline stage — `queued → rendering → extracting → importing → done` — computed from data the pipeline already writes, with **no new schema and no event bus**. A batch ends with a summary of what changed, and statement-imported movements are badged in the ledger with a link back to their source document. |
| Insights vs. pushes | Glanceable things (trends, totals, what's committed) get pixels; things you want to *hear about once when they change* (a subscription price hike, an unrecognized recurring charge) get **pushed** via the existing cron + Telegram, not buried in a dashboard; one-off curiosities stay questions for the agent. PRP 07 applies this split. |
| Finance dates | Written to the household's **real Google Calendar** through the existing pen (`integrations/calendar/agent-event.py`), never a bespoke finance-calendar widget — the family already looks at that calendar. |
| `/finanzas` IA | The page becomes a **rail-navigated surface** (PRP 05) before the new sections land, reusing the Command Deck's responsive pattern: horizontal scrollable strip on mobile, vertical rail on desktop, pure CSS with no drawer state, views on a `?view=` URL param. Six flat views. The pattern is copied from `DeckShell`, **not** extracted into a shared component — two consumers don't justify the abstraction. |
| Agent | **Dedicated `finance` agent** in `agent_fleet_config`, scoped tools + finance skills, delegable from the default assistant. Appears in the Deck and the chat agent panel automatically — zero deck-side work. |
| Money data flow | Unchanged house rule: the daemon reads/writes finances **only** through `/api/finanzas*` with Bearer `OPENCLAW_GATEWAY_TOKEN`. Supabase stays the single source of truth; no daemon-side finance store. |
| Ledger integrity | `finance_movements` stays **append-only**. Statement imports add provenance columns (`source_document_id`, `external_ref` fingerprint) — never edits, corrections keep the existing `is_correction` mechanism. |
| Privacy | Statements land in a **private** Supabase Storage bucket (`finance-documents`, signed URLs only, explicit storage policies — "private" is not a policy) — unlike the public `generated-images` bucket used for chat images. RLS posture identical to the other finance tables: select owner/admin, writes service-role only. See "Security posture" below for where statement contents actually travel. |
| Ingest model | **PDF statements, not bank aggregation** (Plaid/Belvo). Deliberate: LatAm aggregator coverage is patchy, and aggregation means custodying bank credentials or tokens — a categorically larger liability than storing PDFs. **The consequence to accept up front: data arrives monthly, so burn and runway always reflect last month, not today.** Documented as a characteristic, not discovered later as a disappointment. |
| Categorization | A persisted **merchant→category rules** table (PRP 03), not per-statement model judgement. Without it the same merchant drifts between categories across months and silently corrupts every trend — invisible until months of data exist. The model decides once per *merchant*; user corrections are permanent and never overwritten. |
| Base currency | **Configurable per installation** (`installation_modules.settings.base_currency`, Settings-editable), because MXN is currently hardcoded structurally — 40 `_mxn` fields holding MXN-*normalized values*, an MXN-shaped FX object, and a hardcoded fallback rate. This installation runs **USD**. Every `*_mxn` identifier is renamed to `*_base` (a field named `_mxn` holding USD is how a real financial bug gets written later), historical snapshots are converted at *their own* stored FX so charts have no step discontinuity, and absent config still defaults to MXN so existing installations are unaffected. Landed in PRP 02 alongside the liability math, since both rewrite the same function. |

## What actually shipped (and what QA changed along the way)

| PRP | PR | The thing worth knowing |
|---|---|---|
| 01 Modules config | #2 | Disabled modules answer **404, not 403** — including to bearer callers, so an agent reports the real reason instead of hallucinating around a silent failure. Settings' `settings` jsonb is **merged**, so a partial PATCH can't drop `base_currency`. |
| 02 Money math | #3 | MXN was **structural, not cosmetic**: 26 `_mxn` refs in one route, an MXN-shaped FX object, a hardcoded fallback. Renaming to `*_base` made the typechecker find every call site — dropping `formatCurrency`'s `'MXN'` default alone surfaced 13 stale ones. Live: a 3,400 MXN expense reads `3400` under MXN and **`194`** under USD. |
| 03 Ingestion pipeline | #4 | **QA found the drift the epic was designed to prevent, in the fix itself.** `STARBUCKS #1234 CDMX` and `STARBUCKS #9987 POLANCO` normalize differently, so Starbucks was `comida` one month and `otros` the next. No normalizer fixes it — nothing structural separates that pair from `UBER TRIP`/`UBER EATS`. Rules are now keyed on the merchant the **model names**; dedup keeps the literal line. |
| 04 Agent + memory | #5 | The brain became read/write. Agent-written memories carry `metadata.source: agent` — a folder holding both curated and generated notes, where you can't tell which is which, stops being trustworthy as a record of what its owner thinks. Also found: `visibleToRoles` in `agents.example.json` is documentation, not enforcement — the daemon's file schema doesn't parse it. |
| 05 Rail shell | #6 | The move surfaced two live bugs: the FX line had rendered **blank** since PRP 02 (`fx.usd_mxn` is legacy-optional), and a **mortgage was displayed as money you have** — same column, same sign as a chequing account. Survivable buried in a scroll; in a view named "Balance" it is the headline and it is backwards. |
| 06 Documents UI + chat | #7 | The stage indicator's one job: **never animate a stage that isn't running**, because a progress bar that lies converts "something is wrong" into "be patient". QA found a category correction from a captured movement silently matching nothing — fixed by backfilling `merchant_key`. |
| 07 Insights | #8 | Two libraries whose failure modes produce *plausible wrong answers*: a 31st charge rolling into the next month (`new Date(2026,3,31)` is May 1st), and a payment that never amortizes reported as "100 years" instead of "never". Both unit-tested; payoff verified against an independently written amortization loop (154 payments, 846,741 interest — identical). |
| 08 Docs + QA | #9 | `docs/FINANCES.md` rewritten around the pipeline, including a **"what leaves this installation"** section an owner can hand to their family. Deck picked up the agent, both skills and both crons with **zero deck code touched**. |

### Verified live, end to end

Upload at `01:08:17` → ingest run at `01:08:21`. The agent released stale claims,
claimed the document, downloaded it, read it, and — the fixture being a truncated
PDF — marked it `error` with a specific reason, imported nothing, and said so.
Also verified against the real project: three-way claim races (one winner), a
45-minute orphan reclaimed while a fresh claim was untouched, the ordinal case
(two identical same-day charges both import; re-import yields zero duplicates),
user rules beating the agent on the next import, module-off returning 404 from a
real session on every finance route, `business` mode dropping the documents view,
and a privacy sweep finding no signed URL and no statement text anywhere the docs
don't say it can be.

### Not verified here — needs the owner

1. **Calendar sync** (PRP 07, item 9) ships as an example cron, **unregistered**.
   The acceptance is "running twice creates zero duplicates", and verifying it
   means writing real events into the family's Google Calendar, where a failed
   test leaves duplicates somewhere a person looks daily. One supervised run,
   then it's a one-line copy from `crons.example.json`.
2. **Fidelity of a real multi-page statement** read against its PDF side by side,
   and the injection-probe PDF.
3. **A genuine `member` session** — the policy functions are verified, but no
   second user exists to sign in as.
4. **The Telegram digest as a real message** — the cron and skill are in place;
   nobody has read one from a real month of data yet.

## Verified ground truth (what exists — reuse, don't rebuild)

- **Data model**: `supabase/migrations/20260712010000_finances.sql` — 4 tables
  (`finance_accounts/movements/snapshots/recurring`), account kinds
  `banco|credito|wallet|efectivo|revenue|por_cobrar` (no investment/mortgage/
  car-loan kinds yet), append-only ledger with `is_correction` +
  `corrects_movement_id`.
- **API**: `src/app/api/finanzas/route.ts` — GET summary (burn/runway/series)
  + POST `add_movement|add_snapshot|add_recurring`; auth = session
  (owner/admin) or Bearer token; accounts referenced by name with
  self-correcting error responses.
- **UI**: `src/features/finances/` — read-only page, charts, category
  labels/colors, canonical category lists in `types/finances.ts`.
- **Daemon tools**: `daemon/src/agent/tools/finanzas.ts` — `add_movement`,
  `query_finances`; shipped skill `daemon/skills/finance-analyst/`
  (`category: "finance"` — the Deck groups by this).
- **Agent fleet**: `agent_fleet_config` Supabase table, Settings-editable, hot
  reload via `POST /agents/reload` (`daemon/README.md`, PRP 13). Per-agent
  `tools`/`skills`/`canDelegateTo` scoping (multi-agent epic PRP 03).
- **Uploads**: `src/app/api/storage/upload/route.ts` — images only, 10 MB,
  **public** bucket. Chat composer upload/paste UX in
  `src/features/chat/components/ChatPanel.tsx` (~line 1179+).
- **Brain**: `MEMORY_ROOT` markdown is read-only today (`docs/ARTIFICIAL-BRAIN.md`,
  `src/features/cerebro/server/graph.ts`) — **no write path exists**; Neuronas
  auto-detects the flat Claude-Code-memory shape (PRP 12): frontmatter
  `name`/`description`/`metadata.type`, `MEMORY.md` index, `[[wiki]]` links.
- **Module gating**: none exists. Role-based route gates in
  `src/lib/permissions.ts` (`/finanzas` is currently owner-only) + `NAV_LINKS`
  in `src/shared/components/SidebarNav.tsx`. Closest config precedent: the
  single-row `local_events_config` table (PRP 09).
- **Deck**: auto-inventories skills (`daemon/skills/`), agents (fleet), crons
  (`crons.json`) — a new finance agent/skill/cron appears with zero deck code
  (`docs/COMMAND-DECK.md`).

## Architecture in one paragraph

The **app** owns storage and structured data: a private `finance-documents`
bucket, a `finance_documents` table (status machine:
`uploaded → processing → processed | error`, plus a full-text-indexed
`markdown` rendition of each statement), new `/api/finanzas/documents*`
routes, and new POST actions (`import_movements` with fingerprint dedup,
`update_document`) on the existing `/api/finanzas` contract. The **daemon**
owns intelligence: a `finance` agent equipped with a new `statement-ingestion`
skill whose tools list pending documents, fetch a signed URL, and extract in
**two passes** — pass 1 transcribes the PDF to markdown once, pass 2 (and
every future re-run) structures that cheap text into movements — writing
results back through the app's API, then recording a per-statement curated
memory through a new app-side memory-write endpoint
(`POST /api/cerebro/memory`) so the brain's Neuronas room tracks financial
history with zero brain-side changes. Raw statement text never reaches
`MEMORY_ROOT`; only the curated summary does. A cron sweeps for unprocessed
documents; the `/finanzas` page and chat PDF attachments are just two doors
into the same pipeline. A generic `installation_modules` table gates the whole
surface (nav, routes, APIs) per installation.

## Architectural invariants (the rules that keep this correct)

The pipeline is agent-orchestrated and multi-triggered, which is where the
non-obvious failure modes live. Five invariants, each with a named owner:

| Invariant | Why | Where |
|---|---|---|
| **The server enforces the state machine** — `update_document` rejects illegal transitions (no `uploaded → processed`, no `processed` without an attempted import) | The call order lives in a skill prompt, which is guidance, not a constraint. Without a guard, an agent that skips `import_movements` reports a green "Done" over zero data | PRP 02 |
| **Dedup fingerprints carry an occurrence ordinal** | Without it, two genuinely separate identical same-day transactions collapse into one, and the loss is reported as a reassuring "1 duplicate skipped" | PRP 03 |
| **Claiming is atomic; listing is not claiming** | Two triggers (upload auto-start + sweep) can otherwise hand one document to two turns | PRP 03 |
| **Every in-flight state is reclaimable** — the sweep resets stale `processing` rows, and the UI distinguishes working from abandoned | Otherwise one crash orphans a statement permanently behind an indefinite spinner | PRP 03 / 06 |
| **Derived snapshot columns are a rebuildable cache; raw `balances` + `fx` are canonical** | Makes base-currency switching repeatable and auditable instead of accumulating rounding drift with no way to spot a stale figure | PRP 02 |

**Module boundary.** This epic adds six tables, an agent, two skills and three
crons to what is meant to be a white-label OS where finance is *one module
among many*. Keep it extractable: nothing outside `src/features/finances/`
and the finance API routes imports finance internals, and the daemon's
finance tools stay separable from its core. `installation_modules` already
pushes this way — treat it as a rule, not a hope.

## Security posture (verified against the code, not assumed)

Statements are the most sensitive data this app will hold. Five gaps were
found in the original design and are fixed in the PRPs below; they're
collected here so the posture is reviewable in one place.

| Concern | Where it's handled |
|---|---|
| **Statement text reaches the model and persists in SDK transcripts**, which `/deck` → Sessions renders (`GET /deck/sessions/:id/transcript`). Owner/admin on both sides, so data *spread*, not escalation — but it must be a decision, not a surprise | Documented in PRP 08; skill quotes masked identifiers only (PRP 03) |
| **`redactSecrets()` doesn't cover financial PII** — its patterns (`daemon/src/security.ts:126`) match credential shapes only (`TOKEN=`, `Bearer`, `sk-ant-`, base64) and will never touch an account number or balance | Account-number patterns added, PRP 03 |
| **No temp-file cleanup exists** — the daemon downloads PDFs to `DATA_DIR/tmp/` and nothing in the codebase deletes them | Cleanup in `finally` + orphan sweep at boot, PRP 03 |
| **Signed URLs are bearer capabilities** — one in a log or transcript is a working link to a bank statement | Never-log rule + grep check in acceptance, PRP 03 |
| **Upload triggers model work** — unbounded uploads are a cost attack | Rate limit following the existing `src/actions/auth.ts` precedent, PRP 02 |

The real injection defense is structural rather than the preamble: imports
are append-only and carry `source_document_id`, so movements induced by a
malicious PDF are traceable to their cause and correctable.

## PRPs (phases — each leaves the system runnable)

| # | PRP | Delivers |
|---|---|---|
| 01 | [Modules config](01-modules-config.md) | Generic per-installation module enable/disable (`installation_modules` table + helper + Settings UI + nav/route/API gating), finances as first consumer with `family`/`business` modes |
| 02 | [Money math: base currency, liabilities & documents](02-finance-data-model-documents.md) | Configurable base currency (`*_mxn` → `*_base`, FX inversion, historical conversion), new account kinds (investment/mortgage/car-loan), liabilities in net worth, `finance_documents` table, private storage bucket, upload/list/status API routes |
| 03 | [Statement ingestion pipeline](03-statement-ingestion-pipeline.md) | Daemon `statement-ingestion` skill + tools, `import_movements` dedup action, ingest cron, end-to-end PDF → ledger flow |
| 04 | [Finance agent + brain memory](04-finance-agent-and-memory.md) | Dedicated `finance` fleet agent, `POST /api/cerebro/memory` write path, per-statement memories + monthly finance rollup cron |
| 05 | [Finances shell](05-finances-shell.md) | Restructures `/finanzas` from one long scroll into a rail-navigated surface (six views, Deck's responsive pattern — horizontal strip on mobile, vertical rail on desktop, `?view=` deep links); folds the orphaned `/finanzas/cobros` route in. No new data |
| 06 | [Family finances UI + chat uploads](06-family-finances-ui-chat-uploads.md) | `/finanzas` documents view (dropzone, status list, text search), debts/investments in the balance view, mode-aware rendering, PDF attachments in the chat composer |
| 07 | [Insights, signals & dates](07-insights-signals-dates.md) | The comparison/forecast layer: month-over-month category movers, upcoming commitments, stacked net-worth-over-time, annualized subscriptions, savings rate, debt payoff projection — plus **pushed** signals (subscription drift, zombie charges) via a monthly Telegram digest, and finance dates written to the real calendar through the existing pen |
| 08 | [Docs + QA](08-docs-qa.md) | `docs/FINANCES.md` rewrite, AGENTS.md/README updates, example fleet+cron config, Deck verification, end-to-end QA with real statements |

Order matters: **02 now needs 01** (base currency is a module setting), and
both unblock 03;
03 unblocks 04; **05 must precede 06** — otherwise 06 builds two big sections
into a long scroll and 05 then restructures them, doing the layout work twice;
06 also needs 02's documents API and is best QA'd after 03; 07 needs 05's
views and 03's imported movements (drift/zombie detection reads them); 08
closes.

05 is the one phase with no dependency on the rest of the epic (it's pure IA
work on existing data), so it can ship early and independently if the
statement work slips.

## Ship pipeline per phase (same as command-deck epic)

1. Branch off `main` → implement → `npm run typecheck` (app + daemon),
   `npm run i18n:lint`, `npm run build`, `npm test -w daemon`.
2. Per-phase QA per the PRP's acceptance section.
3. Commit → push → PR to origin (`pedrod2g/business-os-pedrod2g`).

## Epic-level acceptance (the bar for "done")

- Owner uploads a real bank statement PDF on `/finanzas` (or attaches it in
  chat), watches it advance through the pipeline stages on screen starting
  within seconds, and when it lands: the document row is `processed`, its
  transactions exist as movements (re-uploading the same file imports **zero**
  duplicates), balances appear in the document record, a searchable markdown
  rendition is stored, and a curated memory exists under `MEMORY_ROOT` that
  Neuronas renders.
- Re-running extraction on an already-rendered document does not re-read the
  PDF, and a phrase that appears only in a statement's body text finds that
  statement via search.
- Mortgage/car-loan/investment accounts exist as first-class kinds and net
  worth math includes liabilities as negatives.
- Disabling the finances module in Settings hides it from nav, blocks the
  route and its APIs, and the daemon's finance tools fail gracefully.
- The Deck shows the `finance` agent, both finance skills, and the ingest cron
  with real usage stats — with zero deck-side code changes.
- `/finanzas` navigates by rail on desktop and by a horizontal strip on
  mobile, every view deep-linkable, and nothing that exists on today's page
  went missing in the restructure.
- A real monthly digest lands in Telegram naming the month's category movers,
  any subscription that changed price, any recurring charge nobody declared,
  and what's committed next month — and running the calendar job twice
  creates zero duplicate events.
- The same merchant categorizes identically across months without the model
  being re-consulted, and a user's correction is permanent.
- Every item in "Security posture" and "Architectural invariants" above is
  verified by its named acceptance check, not by inspection — in particular:
  two identical same-day transactions both import, an abandoned run recovers
  on its own, and an agent that skips the import step gets a rejection
  instead of a green checkmark.
- A wrongly-imported statement can be deleted, taking exactly its own
  movements with it, and the family can export their data as CSV.
- All strings via next-intl in both locales; existing test suites green.
