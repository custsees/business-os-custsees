# PRP 08: Chat demo and cross-surface polish

> **Epic:** Demo Mode (`demo-mode`)
> **Status:** Not started.
> **Dependencies:** PRPs 01–07 (this is the closing pass).
> **Branch:** `feat/demo-mode-chat-and-polish`, from `main` after PRP 07.
> **Ships:** demo conversations, then the pass that makes eight independently-
> built surfaces feel like one feature — plus the docs this epic owes.

---

## Part A — Chat (`/chat`)

### Ground truth (verified 2026-08-15)

- `/api/chat/sessions` lists conversations; `/api/chat/sessions/[sessionId]/
  messages` loads a transcript. `useChat.ts` owns the live turn.
- Streaming goes to `/api/chat/stream`, which proxies to the daemon. Voice
  (`/chat?tab=live`) is a lazily-mounted separate tree.
- Per-user conversation isolation and per-role agent access are
  **server-enforced** (`src/lib/agent-access.ts`).

### Changes

- A demo transcript set: 5–6 conversations across different agents, each with
  a plausible multi-turn exchange including at least one tool call and one
  delegation, so the transcript viewer's full vocabulary is demonstrable.
  Bilingual data file, per the epic's content rule.
- The session list and transcript viewer check `useDemoMode()` and read the
  demo set instead of fetching.
- **Live turns are not faked.** With demo on, sending a message either (a)
  still reaches the real daemon, or (b) is disabled with an explanation.
  **(b) is the recommendation** — a fabricated assistant reply is the one
  piece of demo data in this whole epic that could be mistaken for the product
  actually working, and debugging "why did the agent say that" against a
  scripted reply would waste real time. Whichever is chosen, say why.
- The voice tab is out of scope. It is a separate tree, it needs live
  credentials to do anything, and there is no honest way to demo it.

---

## Part B — Cross-surface pass

By this point eight surfaces have opted in across seven PRPs. This part makes
them consistent.

### 1. Badge consistency

Walk all eight and confirm each renders `<DemoBadge />` in an equivalent
position with equivalent prominence, and that Finanzas' stronger treatment
(PRP 06) is the only deliberate exception. A surface that quietly shipped
without a badge is a disclosure bug, not a polish item.

### 2. Reset semantics (hazard 9)

Confirm all eight honor PRP 01's contract: off does not clear,
`resetDemoSurface` restores pristine, `resetAllDemoSurfaces` clears every key
in `DEMO_SURFACES`. Verify the Settings reset affordance actually reaches all
eight — a surface whose store key drifted from `demoStoreKey()` would silently
survive a reset.

### 3. Empty-state signposts

Decision 4 put the control in Settings only, and decision 2 turned it off by
default — so the app must tell people the feature exists. Every surface that
can render empty should point at Settings → Demo from its empty state, in the
same voice. PRP 02 established the pattern for Mission Control; apply it to
Board, Calendar, Finanzas, Cerebro and Chat.

### 4. The seal, verified globally

`grep` the tree and confirm:

- No route under `src/app/api/` imports any demo dataset or demo helper.
- No demo module imports `createServiceClient` or `@/lib/supabase/server`.
- `DEMO_MODE_COOKIE` is read only from client code and Settings.

Write these as an actual test (a source-scanning unit test in the spirit of
`src/lib/custom-actions/secret-leak.test.ts`, which already does this class of
check in this repo), not a one-time manual grep. The seal is the epic's central
safety property; it deserves a regression test.

### 5. Accessibility and contrast

The pass every UI epic in this repo owes, and the one
`mission-control-skins` found real defects in. The badge is new colored
chrome appearing on eight surfaces across two themes and three app palettes —
compute WCAG contrast for its text against every ground it lands on, rather
than assuming. Finanzas' banner especially: it is the one element in this epic
whose entire job is to be noticed.

### 6. Docs

- **`docs/DEMO-MODE.md`** (new): what demo mode is, the eight surfaces, the
  cookie, the interception rule and why it exists, the write-sealing contract,
  the reset contract, and how to add a ninth surface.
- **`AGENTS.md`**: a "Known alpha gaps" bullet in the established style, plus
  — more importantly — a line in the operator section stating that demo mode
  is browser-only and that **no agent-facing API ever returns demo data**, so
  a future session doesn't try to "help" by wiring one up.
- **`docs/MISSION-CONTROL.md`**: update for PRP 02's regression; it currently
  describes a page that is always fictional.
- **`docs/COMMAND-DECK.md`**: update for PRP 03; it documents `?mock=1`.
- **`PRPs/epics/README.md`**: move this epic's row to shipped.

### 7. Housekeeping found while scoping

Move `PRPs/epics/mission-control/` to `PRPs/completed/epics/` and correct its
"Not started" status block and index row — that epic shipped in PRs #115–#118.
Small, unrelated to demo mode, and it should not be lost.

## Acceptance

- Demo on: `/chat` lists demo conversations and opens their transcripts with
  no request to `/api/chat/sessions`; sending is disabled (or explicitly
  justified) and the voice tab is untouched.
- All eight surfaces carry a badge; all eight honor the reset contract; all
  applicable empty states signpost Settings.
- The source-scanning seal test passes and fails when deliberately broken
  (verify by temporarily importing a demo module into an API route).
- Contrast computed and recorded for the badge on both themes and all three
  palettes; failures fixed, not noted-and-shipped.
- `docs/DEMO-MODE.md` exists; `AGENTS.md`, `docs/MISSION-CONTROL.md`,
  `docs/COMMAND-DECK.md` and `PRPs/epics/README.md` updated.
- `npx tsc --noEmit`, `npm run test -- --run`, `npm run i18n:lint`,
  `npm run build` clean.
- The epic README gains a status block recording what shipped, every
  deliberate deviation, and — honestly — what a live session could not verify:
  the browser click-through across 8 surfaces × demo on/off × two themes ×
  two locales × mobile width, a live Supabase round-trip confirming no demo
  row was ever written, and a real agent turn confirming it sees real data
  while the browser shows demo.
