# EPIC: Demo Mode (`demo-mode`)

> **Status: done.** Scoped 2026-08-15 from an owner brief ("agrega un botón
> demo … revisa todos los lugares"), with four load-bearing decisions
> confirmed via AskUserQuestion (see [Fixed decisions](#fixed-decisions)).
> All 8 PRPs shipped and merged to `main` 2026-08-15/16 (PRs #127-#134), each
> independently, in the order written — 01 first (everything else depends on
> it), 02-08 each self-contained.
>
> **The scoping pass itself was the deliverable the brief actually asked
> for.** Verified against the code rather than assumed: only two surfaces
> had demo data going in (Mission Control's always-on fixtures, the Deck's
> own `?mock=1`), sharing no mechanism between them; `/activity`,
> `/ops`, and `/conversations` turned out to be pure redirects into `/deck`,
> so their demo is the Deck's for free — 8 real surfaces, not the 11 the nav
> implies; and Board's `useTasks` write path turned out to be
> `supabase.from('tasks')` calls scattered across four components with no
> API route in between, which is the finding that forced the epic's central
> rule.
>
> **The rule: demo data is constructed in the browser, never on the
> server.** Not merely documented — `src/lib/demo-mode-seal.test.ts` scans
> every route file under `src/app/api/` for a demo-mode import and fails the
> build if one appears, so the guarantee is CI-enforced, not remembered.
> Every write-capable surface's own `seal.test.ts` was verified to actually
> catch a deliberately injected leak (not just written and trusted) —  and
> that verification pass caught a real, exploitable gap in the first two
> such tests (PRP 04's and PRP 05's, both already merged): every pattern
> required the FULL absolute import path, which a relative import
> (`../hooks/useTasks`) would have silently slipped past. Fixed
> retroactively in both, plus the two written afterward, by anchoring on a
> quote/backtick boundary instead of the `@/` alias.
>
> **Two architectures, chosen per surface, not one template.** A fully
> separate tree with its own persisted store (Board, Calendar, Finanzas,
> Chat) wherever the real write path was scattered and unsafe to reuse; the
> real components plus a `demo` flag (Mission Control, Cerebro, Autonomía)
> wherever the real data shape was simple, client-owned, and safe to share.
> Finanzas is the clearest case for why this was a judgment call, not a
> reflex: its `FinanceSummary` is computed server-side across 1600+ lines
> and isn't an importable pure function, so reusing the real page would have
> meant reimplementing that computation — risking exactly the "invented
> number that looks real" failure this epic's own hazard about Finanzas
> named. Got a narrower, deliberately read-only, honestly-simpler summary
> instead.
>
> **One real, deliberate regression, named rather than hidden:** Mission
> Control's fixtures flip from always-on to off-by-default (PRP 02) — the
> page's first load now shows only real in-progress board tasks (often
> itself empty), with a signpost toward `Settings → Demo mode`. The owner
> chose this knowingly (epic decision 2); it is the one user-visible
> behavior change every session working near Mission Control from here on
> should expect, not be surprised by.
>
> Full architecture, the write-sealing/reset contracts, and how to add a
> ninth surface: `docs/DEMO-MODE.md`.
>
> **What a live session could not verify** — the standing gap every epic in
> this repo has recorded: the full browser click-through across 8 surfaces
> × demo on/off × two themes × two locales × mobile width; a live Supabase
> round-trip confirming no demo row was ever actually written (no Supabase
> project reachable from this environment); and a real agent chat turn
> confirming it reads real data while a browser alongside it shows demo (no
> live daemon in this environment either).

## Goal

Give this installation **one switch** that populates every surface with
fictional, deterministic demo data — and, just as importantly, one switch that
turns it all off. Today demo data exists on exactly two pages, governed by two
unrelated mechanisms, one of which has no off switch at all.

The switch lives in **Settings**. It is **off by default on every surface**. It
never touches Supabase, never reaches the daemon, and never changes what an
agent sees.

## Where we actually stand (the analysis)

This section is the deliverable the brief asked for — "revisa todos los lugares
para que podamos hacer este cambio." Every claim below was verified by reading
the code, not assumed.

### The two demo mechanisms that exist today

| | `/mission-control` | `/deck` |
|---|---|---|
| **Data** | 4 JSON files in `src/features/mission-control/data/` — 5 Slack messages, 4 Gmail messages, 5 calendar events, 17 tasks | `buildMockOverview()` + `buildMockMapData()` in `src/features/deck/lib/mock.ts`, generated from a fixed `mulberry32` seed |
| **How it turns on** | **It doesn't.** The store's initial state *is* the fixtures (`mission-control-store.ts` seeds from `fixtureTasksAsMissionTasks()`) | A header chip calls `toggleDemo()` → refetch with `?mock=1` |
| **Interception layer** | Client store seed | **Server** — `/api/deck/overview` branches on the query param |
| **Persistence of the toggle** | n/a | In-memory zustand only (`deck-store.ts`), dies on reload |
| **Writes** | Local only — localStorage key `business-os-mission-control`, with Refresh/Reset | None (read-only views) |
| **Time base** | Pinned to `2026-08-11T09:30:00-05:00` (`FIXTURE_NOW`) | Relative to the real clock (`isoDaysAgo()`) |
| **Language** | Bilingual — content is data, chrome goes through `missionControl.*` | **Spanish only**, hardcoded in `mock.ts` |
| **Disclosure** | `fixtureNotice` copy, always visible | `deck.demoBadge` chip, only while on |

Four things fall out of that table, and they are the whole reason this epic
exists:

1. **Mission Control cannot be turned off.** The page announces its own
   fiction honestly ("This page runs on a fixed fictional workday
   (2026-08-11) — not today's real date") but offers no path to a real
   dashboard. It is permanently a demo.
2. **The two mechanisms share nothing** — not state, not naming, not a
   disclosure convention, not a language policy, not even an interception
   layer. One is a client store seed; the other is a query param on a server
   route.
3. **The Deck's demo branch lives inside a server route.** That route is
   session-gated (`requireDeckUser()`), so an agent can't currently reach it —
   but it means demo data is *constructible server-side*, one refactor away
   from leaking into a bearer response. This epic closes that door
   permanently (see [The interception rule](#the-interception-rule)).
4. **The Deck's demo content is Spanish-only.** Under a global switch that
   also serves an `en` installation, that becomes a visible defect rather than
   a quirk.

### Everything else is simply empty

No other surface has demo data of any kind. On a fresh installation they render
their honest empty states:

| Surface | Data path | What a new installation sees |
|---|---|---|
| `/board` | `useTasks` → **anon Supabase client directly**, plus `local-first.ts` cache | Empty columns |
| `/calendar` | `/api/calendar/events` (+ `/api/calendar/sources`) | Empty grid |
| `/finanzas` | `/api/finanzas` | `finances.emptyStatePrefix` — "No movements in this range yet…" |
| `/segundo-cerebro` | `/api/cerebro/graph` → **the filesystem** (`MEMORY_ROOT`) | `emptyStateTitle` — "Point `MEMORY_ROOT` at your curated markdown" |
| `/autonomia` | `/api/autonomy/state` overlaying a real curated catalog | Full catalog, every job at its default status |
| `/chat` | `/api/chat/sessions` | No conversations |

`/activity`, `/ops` and `/conversations` are **not** separate surfaces — all
three are pure redirects into `/deck` (`activity/page.tsx` → `/ops` →
`/deck?view=logs`). Their demo *is* the Deck's demo, for free. That is why this
epic covers **8 surfaces**, not the 11 the nav implies.

`/guide` and `/capabilities` are deliberately excluded: `/guide` is authored
explanation with no installation data in it, and `/capabilities` is
configuration — a fake connected Gmail account would be actively misleading,
and this repo's own operator rule already forbids agents from touching
connection state.

### The interception problem

Demo mode has to substitute data at a different layer on almost every surface:

- **Mission Control** — the client *store seed*.
- **Deck** — a *server route* branch.
- **Board** — neither. `useTasks` talks to Supabase through the anon client
  directly; there is no API route to intercept. This is the hardest case and
  it constrains the whole design.
- **Calendar / Finanzas / Cerebro / Autonomía / Chat** — server routes.

A design that intercepts server-side works for six surfaces and cannot work
for Board at all. A design that intercepts in the client hook works for all
eight.

### The interception rule

**Demo data is constructed in the browser, never on the server.** Every
surface's client-side data hook checks demo mode and returns a demo dataset
instead of fetching. Nothing server-side ever knows demo mode exists.

This is not merely consistent — it is the safety property:

- The **agent literally cannot receive demo data**, because no server route can
  produce it. This is stronger than "we remembered to gate the bearer branch,"
  which is the guarantee the current Deck implementation offers.
- It is the only rule that covers `/board`.
- It makes decision 3 (local writes only) fall out for free: if the data never
  came from a server, there is no server to write back to.

The one migration this forces: **`?mock=1` is deleted from
`/api/deck/overview`**, and `buildMockOverview()` is called from a client
component instead. It is already a pure function with no server dependency, so
this is a move, not a rewrite — and it removes a mock branch from a server
route, which is strictly better.

### Consequences that need saying out loud

**Mission Control regresses on first load.** Decision 2 is demo-off-by-default
everywhere, with no exception for Mission Control. The moment PRP 02 lands, a
page that has always shown a full workday shows only the "In progress on the
board" section — often itself empty. This is the honest behavior and the owner
chose it knowingly, but it is a real, user-visible regression and PRP 02 owns
making the resulting empty state good (and pointing at Settings), not
pretending it isn't one.

**Demo mode is discoverable in exactly one place.** Decision 4 puts the control
in Settings only, and decision 2 makes it off by default. A user who never
opens Settings will never learn the feature exists, and will meet Mission
Control as a near-empty page. The mitigation that respects the decision:
empty states link to Settings → Demo. That is not a second control — it is a
signpost, and PRP 02 and PRP 08 own it.

**The badge stops being decorative.** With no header control, the per-surface
"Demo" badge is the *only* thing standing between a screenshot of fake numbers
and someone believing them. Every surface must carry it, unmissably, and
`/finanzas` most of all.

## Fixed decisions

Confirmed by the owner via AskUserQuestion, 2026-08-15. Do not relitigate these
while implementing; if one turns out to be wrong, say so in the PRP's status
block and stop.

1. **Reach: all 8 surfaces.** Mission Control and Deck (which already have
   demo data) plus six new datasets: Board, Calendar, Finanzas, Cerebro,
   Autonomía, Chat.
2. **Off by default, everywhere — including Mission Control.** No per-surface
   default, no grandfather clause. The app never shows invented data until
   someone asks for it.
3. **Writes go to local state, never Supabase.** Demo mode is playable, not
   read-only: drag a card, add a movement, close a job — all of it lands in
   browser-local state and vanishes on reset. Nothing reaches the database.
4. **The control lives in Settings only.** One switch, next to Palette and
   Mission Control style. No header control, no per-page toggles — the Deck's
   own chip button is retired into a read-only badge.

## Fixed rules (not decisions — safety invariants)

These were not put to the owner because there is no defensible alternative.

- **Demo mode is browser-only presentation state.** No API route reads it; no
  bearer-authenticated route can ever return demo data; the daemon has no
  concept of it. If an agent is asked "what's my balance," it reads the real
  ledger regardless of what the browser is showing.
- **Nothing demo-related is ever persisted to Supabase.** No migration ships
  in this epic.
- **Demo mode never resurrects a disabled module.** `/finanzas` and
  `/autonomia` are gated by `installation_modules`; a disabled module answers
  404 everywhere (this repo's rule: absent, not forbidden). Demo mode does not
  change that.
- **Every demo dataset is fictional and marked as such**, carrying the same
  provenance notice `src/features/mission-control/data/README.md` already
  establishes: no real person, account, company, or transaction.

## The state contract

One cookie, `business-os-demo`, holding `'1'` or absent. Cookie rather than
`localStorage` for the same reason `business-os-mc-skin` is a cookie: it must
be readable in both directions. Unlike the skin, no *server component* branches
on it today — but Mission Control's `page.tsx` is a server component and
Settings must render the switch in its correct position on first paint, so the
same constraint applies. Reusing the established pattern also means one idiom
in this codebase instead of two.

`SameSite=Lax`, not `httpOnly` (the client reads it), 1-year max-age. Absent
means off — the default is the absence of state, not a stored `'0'`.

## Scope

Eight PRPs. PRP 01 must land before any other; PRPs 04-08 are independent of
each other and can land in any order once 01 is in.

1. [01-demo-mode-core.md](01-demo-mode-core.md) — the cookie, the
   `useDemoMode` hook, the Settings switch, the shared `DemoBadge`, and the
   registry of which surfaces participate. No surface behavior changes yet.
2. [02-mission-control-migration.md](02-mission-control-migration.md) — gate
   the existing fixtures behind demo mode; own the resulting empty state and
   the `fixtureNotice` copy change. **This is the regression PRP.**
3. [03-deck-migration.md](03-deck-migration.md) — retire `?mock=1` and the
   Deck's own toggle; drive `buildMockOverview()` from the shared switch,
   client-side. Translate the Spanish-only mock content.
4. [04-board-demo-data.md](04-board-demo-data.md) — the hard one: demo tasks
   and projects behind `useTasks`, including the write path through
   `local-first.ts`.
5. [05-calendar-demo-data.md](05-calendar-demo-data.md) — a demo week that
   moves with the real clock rather than pinning to a fixed date.
6. [06-finanzas-demo-data.md](06-finanzas-demo-data.md) — the highest-risk
   dataset: a plausible fictional ledger, the strongest disclosure treatment
   in the app, and export explicitly blocked.
7. [07-cerebro-and-autonomia-demo-data.md](07-cerebro-and-autonomia-demo-data.md)
   — a synthetic brain graph (Cerebro reads the *filesystem*, so its demo must
   be a constructed object) and a populated autonomy board.
8. [08-chat-demo-and-polish.md](08-chat-demo-and-polish.md) — demo
   conversations, then the cross-surface pass: badge consistency, reset
   semantics, empty-state signposts, docs, and the a11y/contrast check every
   UI epic here owes.

## Hazards

Named now so no PRP has to rediscover them.

1. **Board writes bypass every API route.** `useTasks` mutates through the
   anon Supabase client and `local-first.ts`. Intercepting reads without
   intercepting writes would let a demo drag hit the real database. PRP 04
   must cover both directions, and prove it.
2. **`local-first.ts` caches to IndexedDB/localStorage.** A demo task that
   lands in that cache and survives demo-off would be a real corruption bug —
   the cache is shared with real data. PRP 04 must keep demo state in a
   separate store, never in the real cache.
3. **`mission-control-store` already persists to `business-os-mission-control`.**
   New demo stores need a consistent, collision-free naming scheme, and PRP 01
   should fix it rather than leaving each PRP to invent one.
4. **The Deck's mock is Spanish-only.** PRP 03 must translate ~20 prose
   strings (session prompts, cron results, persona excerpts) or the `en`
   installation gets a half-Spanish Deck. Decide once: demo *content* follows
   the same rule as autonomy catalog content — bilingual data files, not
   `t()` calls.
5. **Fixture time bases differ.** Mission Control pins to 2026-08-11; the Deck
   mock is relative to now. A calendar demo pinned to a fixed date renders an
   empty week the moment the real date passes it. PRP 05 must be
   clock-relative; PRP 02 must not silently change Mission Control's pinning
   (it is deliberate and documented in `data/index.ts`).
6. **`RealBoardTasks` mixes real data into a fictional page.** That was a
   deliberate design (the two never share a list). With Board itself gaining
   demo data in PRP 04, the section's meaning changes: when demo is on, does
   it show real in-progress tasks or demo ones? PRP 04 must answer explicitly
   rather than let it fall out of import order.
7. **Module gating vs. demo.** `/finanzas` and `/autonomia` can be off for an
   installation. PRP 06 and 07 must verify demo mode doesn't make a
   404-by-design surface reachable.
8. **Existing tests read fixtures directly.** `momentum.test.ts`,
   `merge.test.ts`, `selectors.test.ts` and `board-handoff.test.ts` all import
   fixture data. They test pure functions on explicit inputs, so gating the
   *page* shouldn't touch them — but PRP 02 must confirm that rather than
   assume it, exactly as `mission-control-skins` confirmed its own shared-core
   boundary.
9. **Reset semantics.** Mission Control has Refresh/Reset. Seven more demo
   stores need a way back to pristine, or an edited demo outlives a dataset
   change. PRP 01 should define one reset contract; PRP 08 should verify all
   eight honor it.
10. **Cerebro reads the filesystem.** Its demo cannot be "a different folder" —
    `graph.ts` runs in Node and is explicitly read-only. The demo graph has to
    be a constructed `CerebroGraph` object on the client. PRP 07.
11. **Volume of authored bilingual content.** Six new datasets × 2 locales is
    substantial. Follow the `src/features/autonomy/data/` precedent (bilingual
    JSON, validated by a script) rather than scattering strings into
    `messages/*.json`. Demo *content* is data; demo *chrome* is i18n.
12. **`npm run i18n:lint` must stay green.** New Settings copy and badge copy
    go through `useTranslations()`. Dataset prose does not — it lives in data
    files, same as the autonomy catalog.

## Verification

Every PRP: `npx tsc --noEmit`, `npm run test -- --run`, `npm run i18n:lint`,
`npm run build`. PRP 08 additionally owns the cross-surface pass.

Known in advance as unverifiable in this environment, consistent with every
epic in this repo: no browser click-through (8 surfaces × demo on/off × two
themes × two locales × mobile width), no live Supabase round-trip, and no
second `member`-role session. Record what was and wasn't checked; do not claim
a pass that didn't happen.

## Found while scoping (unrelated, worth fixing)

`PRPs/epics/README.md` lists the `mission-control` epic as "Scoped 2026-08-15.
Not started" and `PRPs/epics/mission-control/README.md` carries a "Status: Not
started" block — but that epic shipped in PRs #115–#118 (`git log --reverse --
src/features/mission-control/`), and the follow-on `mission-control-skins` epic
is already in `PRPs/completed/epics/`. The folder should move to `completed/`
and the index row should say so. Not this epic's job, but it should not be lost.
