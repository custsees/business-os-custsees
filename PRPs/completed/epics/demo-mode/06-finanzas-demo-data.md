# PRP 06: Finanzas demo data

> **Epic:** Demo Mode (`demo-mode`)
> **Status:** Not started.
> **Dependencies:** PRP 01.
> **Branch:** `feat/demo-mode-finanzas`, from `main` after PRP 01.
> **Ships:** a fictional ledger — movements, monthly snapshots, recurring
> charges, accounts — with the strongest disclosure treatment in the app, and
> export explicitly blocked.

---

## Goal

Make `/finanzas` demonstrable without ever creating a situation where someone
mistakes invented money for real money. This is the epic's highest-risk PRP,
and the risk is not technical — it is that a screenshot of demo numbers looks
exactly like a screenshot of real ones.

## Ground truth (verified 2026-08-15)

- `useFinances.ts` fetches `/api/finanzas?<period>&accounts=…`; the period is
  global and recomputes the whole page (curve, KPIs, runway).
  `useFinanceDocuments.ts` covers the statement-PDF surface.
- Routes: `/api/finanzas`, `/api/finanzas/documents` (+ `/[id]`,
  `/[id]/url`, `/process`), `/api/finanzas/export`, `/api/finanzas/signals`.
- **`/api/finanzas` accepts the bearer token** — `docs/FINANCES.md` and the
  agent operator table both route `add_movement` / `add_snapshot` /
  `add_recurring` / `import_movements` through it. This is precisely why the
  epic forbids server-side demo interception: a demo branch on this route
  would be one refactor away from feeding an agent fabricated balances.
- The module is gated by `installation_modules` (off / `family` / `business`)
  with a configurable base currency, and a disabled module answers **404, not
  403** (hazard 7).
- The page already has an honest empty state
  (`finances.emptyStatePrefix/And/Suffix`).
- Base currency for this installation is USD, and the owner's stored memories
  record real balances. **Demo figures must not resemble them** — see below.

## Detailed changes

### 1. The dataset — `src/features/finances/data/demo/`

Bilingual JSON, same convention as PRP 04/05. Content requirements:

- 3–4 fictional accounts (a checking, a card, a savings, optionally a loan)
  with obviously invented institution names — **not** Chase, Amex, PayPal,
  TruStone, Royal Credit Union or SoFi, all of which appear in this
  installation's real records.
- ~120 movements over ~6 clock-relative months, so the curve, the period
  picker, the account filter, the KPIs and the runway all have something to
  compute.
- Monthly snapshots and a few recurring charges, so those surfaces aren't
  empty.
- Round, obviously-synthetic magnitudes. A demo balance of `4,250.00` reads as
  a demo; `4,482.80` reads as a real statement.
- Clock-relative dates, per hazard 5.

### 2. Interception

`useFinances` and `useFinanceDocuments` check `useDemoMode()` and early-return
the demo dataset. **No change to any route under `/api/finanzas/`** — that is
the point.

### 3. Disclosure — the strongest in the app

This is the PRP where `DemoBadge`'s block variant (PRP 01) earns its keep:

- A persistent, high-contrast banner across the top of `/finanzas` while demo
  is on, not a small chip in a corner. It must survive scrolling to a KPI card
  and screenshotting that card — meaning the badge treatment also appears on
  the KPI block itself, not only in the page header.
- Copy states plainly that these figures are invented and that the agent does
  not see them.

### 4. Export is blocked

`/api/finanzas/export` produces a file that outlives the browser session and
carries no badge. While demo is on, the export control is **disabled with an
explanation**, not silently exporting demo data and not silently exporting the
real ledger either — both are wrong, in different ways.

### 5. Statement upload is blocked

`/api/finanzas/documents` accepts a PDF and hands it to the ingestion skill.
Uploading a real statement while the page shows a demo ledger is incoherent
and would put real data behind a demo badge. Disable the upload affordance
while demo is on, with the same explanation.

## Hazards specific to this PRP

- **Module gating (hazard 7).** If `finances` is disabled for the
  installation, `/finanzas` 404s. Demo mode must not make it reachable. Verify
  explicitly.
- **Currency.** The installation's base currency is configurable and this one
  is USD. The demo dataset must render in whatever the installation is set to,
  not hardcode a symbol — a demo that silently displays USD figures under an
  MXN installation is the exact class of bug the stored
  `finanzas-moneda-base-usd` memory records.
- **The agent must stay blind.** After this PRP, ask the agent for a balance
  with demo on and confirm it answers from the real ledger. That round-trip
  needs a live daemon, so if it can't run, say so rather than claiming it.

## Acceptance

- Demo on: the full page computes — curve, KPIs, runway, period picker,
  account filter — from the demo ledger, with **zero requests to
  `/api/finanzas`**.
- Demo on: export and statement upload are both disabled with visible
  explanations.
- Demo on: the disclosure banner is present and a KPI card screenshotted in
  isolation still carries a demo marker.
- Demo off: `/finanzas` is identical to today; no demo movement exists in
  Supabase.
- With the `finances` module disabled, `/finanzas` 404s regardless of demo
  state.
- Demo figures render in the installation's configured base currency.
- `resetDemoSurface('finanzas')` restores the pristine ledger.
- `npx tsc --noEmit`, `npm run test -- --run`, `npm run i18n:lint`,
  `npm run build` clean.
