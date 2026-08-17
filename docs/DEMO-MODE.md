# Demo Mode

One switch, in Settings, that fills the app with fictional, deterministic
demo data — off by default, on until you turn it off. Shipped by the
`demo-mode` epic (`PRPs/completed/epics/demo-mode/`, 2026-08-16), replacing
two unrelated mechanisms that predate it: Mission Control's always-on
fixtures (no off switch existed) and the Command Deck's own `?mock=1`
toggle (Spanish-only, in-memory, gone since PRP 03).

## The one rule everything else follows

**Demo data is constructed in the browser. No server code path may ever
produce it.**

Not "gated harder" — absent. No API route branches on demo mode; no server
component resolves it; the daemon has no concept of it and never will. This
is what makes it structurally impossible for an agent to receive fabricated
data, rather than a promise that depends on someone remembering to check a
flag before a bearer-authenticated response goes out. `src/lib/demo-mode.ts`
is imported only by client hooks and Settings — grep for its two forbidden
patterns (`lib/demo-mode`, `hooks/useDemoMode`) inside `src/app/api/` and you
will find zero matches; `src/lib/demo-mode-seal.test.ts` asserts exactly that,
across every route file, as a CI-enforced regression test.

## The eight surfaces

| Surface | Architecture | Write path |
|---|---|---|
| Mission Control | Shell gates the existing fixture store (`hasHydrated && demo`) | Store untouched; edits persist as before |
| Deck | `buildMockOverview()`/`buildMockUsage()`/`buildMockMcpRuns()` client-side, in `useDeckOverview`/`useDeckUsage`/`useDeckMcpRuns` — **all three**, see below | Read-only |
| Board | Fully separate tree (`features/tasks/demo/`) | `useDemoBoardStore`, own persisted store |
| Calendar | Fully separate tree (`features/calendar/demo/`) | `useDemoCalendarStore`, own persisted store |
| Finanzas | Fully separate tree (`features/finances/demo/`) | **Read-only** — no matching UI for the real page's one write action |
| Cerebro | Real components (`GraphCanvas`/`NodePanel`/`SynthesisPanel`) + a `demo` prop | Read-only; synthesis disabled |
| Autonomía | Real hook (`useAutonomyState`) branches internally | `useDemoAutonomyStore`, scoped per catalog mode |
| Chat | Fully separate tree (`features/chat/demo/`) | Read-only; sending disabled |

Two different architectures, chosen per surface, not a single template:

- **Fully separate tree** (Board, Calendar, Finanzas, Chat): used wherever the
  real surface's write path is scattered across multiple components calling
  Supabase or a queueing layer directly. Building a parallel UI with its own
  store means the demo tree has no *capability* to reach the real database —
  not a guarded capability, an absent one. This is the safer default; reach
  for it unless there's a specific reason not to.
- **Shared components + a `demo` flag** (Mission Control, Cerebro, Autonomía):
  used where the real data shape is simple and client-owned (not a
  server-computed aggregate) and the visualization itself is generic and
  safe to reuse. Cerebro's `CerebroGraph` is a plain object with no
  side-effecting reads; Autonomía's catalog is real, curated content and
  only the per-job *overlay* needed swapping. Finanzas' `FinanceSummary`, by
  contrast, is computed server-side across 1600+ lines and isn't an
  importable pure function — reusing the real page there would have meant
  reimplementing that computation, risking exactly the "invented precision"
  a financial demo most needs to avoid. That's why Finanzas got a separate,
  narrower tree instead.

## The cookie

`business-os-demo` (`src/lib/demo-mode.ts`), `'1'` or absent — absent means
off, never a stored `'0'`. A cookie rather than `localStorage`, mirroring
`business-os-mc-skin`'s own reasoning (`docs/MISSION-CONTROL.md`): the value
needs to be readable from a server component's first paint, where relevant
(Mission Control's server-rendered shell). `useDemoMode()`
(`src/shared/hooks/useDemoMode.ts`) is the only reader; it starts `false` and
self-corrects from `document.cookie` in a mount effect, the same
one-frame-flash trade-off `useMissionControlSkin()` already accepted for the
same class of preference.

## The write-sealing contract

Every surface that supports edits (Board, Calendar, Autonomía; Mission
Control's pre-existing store) follows the same shape:

1. A persisted zustand store, keyed by `demoStoreKey(surface)` —
   `business-os-demo:<surface>` — never the real store, never
   `local-first`'s sync queue.
2. Every mutation is an action on that store. No action ever constructs a
   Supabase client, calls `upsertLocalTask`/`upsertLocalEvent`, or fetches a
   real API route.
3. A per-feature `seal.test.ts` scans the feature's `demo/` directory source
   for forbidden import patterns (Supabase clients, the real store/hook,
   real API fetches) and fails if one appears. Every one of these tests was
   verified to actually catch a deliberately injected leak before being
   trusted — a source-scan test that's never seen a real failure is a test
   that might not work.

One gap worth remembering: the first two `seal.test.ts` files (Board,
Calendar) required imports to match the FULL path
(`features/tasks/hooks/useTasks`), which a relative import
(`../hooks/useTasks`) would have silently slipped past. Found while writing
Finanzas' equivalent test, and fixed retroactively in all three. If you write
a new one, anchor the pattern on a quote/backtick boundary
(`hooks/useTasks['"\`]`) rather than requiring the `@/` alias.

## The reset contract

`resetDemoSurface(surface)` / `resetAllDemoSurfaces()`
(`src/lib/demo-mode.ts`) clear a surface's `localStorage` key. Turning demo
**off** does not clear anything — your edits are still there if you turn it
back on. Settings' "reset demo data" affordance (visible only while demo is
on) is the only UI path to a pristine dataset.

Read-only surfaces (Finanzas, Cerebro, Chat) have nothing to reset — their
demo data is recomputed fresh on every render, deterministically, from a
fixed seed.

## Content is data; chrome is i18n

Every dataset (Mission Control's fixtures, the Deck's mock content, Board's
tasks, Calendar's events, Finanzas' ledger, Cerebro's graph, Autonomía's
overlay labels, Chat's transcripts) is bilingual, authored as data —
`data/*.json` or a locale-keyed object in a `.ts` file — never routed through
`next-intl`. UI *chrome* around the data (buttons, labels, the disclosure
badge) goes through `useTranslations()` like everything else in the app, and
`npm run i18n:lint` enforces that split the same way it already does for
`src/features/autonomy/data/`.

## Clock-relative, not pinned

Every date in every demo dataset is computed relative to `Date.now()` at
read time — an offset in days/hours, never an absolute ISO string baked into
a fixture. Mission Control's own fixtures are the one deliberate exception
(pinned to `2026-08-11`, predating this epic, documented in
`src/features/mission-control/data/index.ts`) — don't follow that precedent
for anything new. A calendar or ledger frozen to one date is empty, and looks
broken, the moment that date passes.

## Fictional, verifiably so

Every account name, person, business, and figure across every dataset is
invented. Finanzas' account names were checked against this installation's
own real institutions (Chase, Amex, PayPal, TruStone, Royal Credit Union,
SoFi) and confirmed not to collide — the one surface where a coincidental
match would be a genuinely bad outcome, not a cosmetic one.

## Adding a ninth surface

1. Add the surface's id to `DemoSurfaceId` in `src/lib/demo-mode.ts`
   (`DEMO_SURFACES` too).
2. Decide separate-tree vs. shared-component-plus-flag using the guidance
   above.
3. Author the dataset as bilingual data, clock-relative where dates are
   involved, fictional and checked against anything real this installation
   might actually hold.
4. If the surface supports writes, give it a persisted store at
   `demoStoreKey(surface)` and a `seal.test.ts` — write the test, then
   verify it catches a real injected leak before trusting it.
5. Render `<DemoBadge />` (or the `variant="block"` treatment for anything
   sensitive) — never a bespoke "Demo" chip.
6. Confirm `src/lib/demo-mode-seal.test.ts` still passes — it scans every
   API route for you, so a mistake at the interception layer fails loudly
   rather than shipping quietly.

## Every fetch on a surface must be demo-aware, not just its main one

Found live, 2026-08-16, from an owner report: "entering the deck in demo
mode, it changes to real data after a second or two."

Two distinct bugs were behind it, and both are traps any future demo surface
can fall into.

### 1. A late response overwrites the demo data already on screen

`useDemoMode()` starts `false` and corrects itself from the cookie in a mount
effect — it cannot resolve server-side, because no server code path is
allowed to branch on demo mode (that is what makes demo mode invisible to
agents). So there is a window, roughly a render, where `demo === false`.

Any effect that starts a **network fetch** in that window keeps running after
the cookie lands. The mock is applied synchronously; the real response
arrives ~1s later and lands *last*:

```
 948ms  send  /api/deck/overview      ← fired on the initial demo:false
1399ms  demo resolves, mock rendered  → "5 Agentes 6 Skills 6 Cron jobs"
2358ms  recv  /api/deck/overview
2559ms  real data overwrites the mock → "7 Agentes 4 Skills 5 Cron jobs"
```

`useDeckOverview`'s own comment used to claim the opposite — that the mock
"supersedes" the wasted fetch. It had the ordering backwards, and that
mistaken reasoning is why the bug shipped.

**The rule:** a hook that fetches based on `demo` must (a) wait for
`useDemoMode()`'s `resolved` flag before its first request, and (b) discard
any response superseded while in flight, via a request-generation ref. (a)
alone is not enough — toggling demo in Settings with the Deck already open,
or a rescan racing a refresh, reopens the same window.

Surfaces that only *render* differently, with no fetch, can keep ignoring
`resolved`.

### 2. A surface's *secondary* fetches get forgotten

`/deck` makes three data calls, and the original demo work only covered the
first. `useDeckUsage` and `useDeckMcpRuns` had no demo branch at all, so with
demo mode on the Consumo view kept showing the installation's **real spend**
(`17,19 US$`) and its **real remote-MCP call history** — connection names,
tool names, agent ids. Usage and cost are exactly what a demo exists to hide.

When opting a surface in, enumerate every `fetch()` it reaches, not just the
one behind its headline widget. The cheap way to check: open the surface with
demo on and watch the network panel — **nothing owned by that surface should
request anything**.

A demo payload must also agree with its neighbours: `buildMockMcpRuns()`
cites the same connection and agent ids `buildMockOverview()` does, enforced
in `src/features/deck/lib/mock.test.ts`. A Consumo view naming connections
the demo Map has never heard of is worse than no demo at all.
