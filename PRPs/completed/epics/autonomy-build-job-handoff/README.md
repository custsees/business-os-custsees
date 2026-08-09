# EPIC: Autonomy — fix the "Build this job" handoff

> **Status:** Scoped, not started. Written 2026-08-07 from an owner-requested
> analysis of whether `/autonomia`'s "Build this job" button works as expected.
> **It does not.** Its headline promise — hand a catalog job to the agent with
> full context — is non-functional in production: the brief it builds is
> discarded by the browser and never reaches the chat composer.
> **Prerequisites:** none. Everything below is a defect fix or a spec
> deviation correction against already-shipped work
> (`autonomy-map` PRP 07, `agent-blueprint-taxonomy` PRP 04).
> **Locked with the owner before writing this doc:** all five decisions in
> "Locked decisions" below.

---

## Goal

Make "Build this job" deliver what `autonomy-map`'s PRP 07 specified and its
acceptance criteria claimed: one project per job (idempotent), the job's state
row updated honestly, and the chat opened with an **editable, unsent** brief
that instructs the agent to file real tasks under that project. Plus the two
adjacent defects found while tracing it.

## Verified ground truth (read the code, not the PRP's claims)

`npm run typecheck` is green and `npm run i18n:lint` passes on `main` at
`26edf47`. **Every defect below is a runtime/contract bug that static analysis
cannot see** — which is precisely why PRP 07's acceptance criteria were checked
off without any of this surfacing.

### F1 — Critical: the brief is silently discarded

`BuildJobButton.tsx:45` navigates to `/chat?prefill=<brief>`. Nothing reads
`prefill`. A repo-wide grep finds the token in exactly one place: the line that
writes it. `ChatPanel` consumes exactly one query param, `sessionId`
(`ChatPanel.tsx:1690`). The user clicks, waits through a spinner, and lands on
an **empty composer** with zero context. `buildJobBrief()` — a whole pure
module with bilingual formatting — is dead code in production.

**The consumer exists under a different name.** `ChatPanel.tsx:545-561` already
implements exactly this feature for `?draft=`: `setInput`, focus, autosize,
cursor-to-end, with the comment *"NUNCA se auto-envía."* There is a shared,
documented hook for it — `src/shared/hooks/useAskAgent.ts` — whose docstring
reads *"This is how 'mirror' surfaces hand an action to the agent instead of
adding operate-buttons of their own,"* and it is already used by
`SearchDialog.tsx:130`. PRP 07 told the implementer to grep for *"an existing
`?prefill=` query param **or similar**"* and to flag it loudly if nothing
existed. Something similar did exist, with a shared hook; the implementer
invented a parallel param instead, built no consumer, and flagged nothing.

**Consequence for the fix: F1 is a small change, not new surface area.** Use
`useAskAgent()`. That also retires the invented `?prefill=` contract rather
than legitimizing a second mechanism alongside `?draft=`.

### F2 — High: Build on a `live` job silently demotes it

Status is PATCHed unconditionally to `in_development`. A job that reached
`live` with linked evidence is downgraded, a `status` audit event is written
(`api/autonomy/state/route.ts:205`), and the board's headline progress drops.
No confirmation, no undo, no mention in the UI.

### F3 — High: duplicate projects

Dedupe is `projects.find(p => p.name === job.name)` against a client array that
is `[]` while `GET /api/projects` is in flight — and the button is enabled the
whole time. Open the drawer, click promptly, get a second project. It also
matches **closed** projects, filing new work into a closed bucket, and breaks
outright if a project is renamed. PRP 07 specified checking
`autonomy_job_state.project_id` **on the state row**; the implementation
matches on project *name* instead. That deviation is the direct cause of the
failure of PRP 07's own *"run it twice — the second run must not create a
duplicate"* criterion.

### F4 — High: every error is swallowed

`res.ok` is never checked on the PATCH. `out.ok === false` from `create`
silently yields `projectId: null`. There is no `catch`. A 403 (member), 404
(module disabled), 422, or 500 all end identically: the user is cheerfully
navigated to a chat with nothing in it. Every *other* mutation in this drawer
routes through `useAutonomyState` and surfaces `toast.error`
(`BoardView.tsx:79-107`). Build bypasses that entire established pattern.

### F5 — Medium: `refresh()` refreshes a phantom (deferred, see Decision 5)

`useAutonomyState` is a plain hook holding its own `useState`
(`useAutonomyState.ts:35`), not a context provider. `BuildJobButton`'s instance
is a **separate** instance from `BoardView`'s, so `refreshAutonomyState()`
updates a map nothing renders — and mounting it fires a wasted extra
`GET /api/autonomy/state` on every drawer open. The same applies to the second
`useProjects()` call (`JobDrawer` already mounts one): a duplicate fetch plus a
duplicate Supabase realtime channel per drawer open.

### F6 — Medium: offered on always-on jobs

`JobDrawer` gates staged content behind `showStagedSections = !isAlwaysOn`, but
renders `<BuildJobButton>` **outside** that guard (`JobDrawer.tsx:398`).
Always-on jobs mean "stays human forever" — the validator enforces
`autonomy: 'manual'` and `blueprint: null` on every one of them. Offering to
automate them contradicts the catalog's own semantics.

### F7 — Medium: hardcoded strings that evade the lint

`locale === 'es' ? 'Construir este job' : 'Build this job'` violates AGENTS.md's
i18n rule. PRP 07's Files section explicitly specified
`src/messages/{es,en}.json — autonomy.build.*`; those keys were never added
(`autonomy.board` has `projectStats`/`viewProject` but no build keys).
`i18n:lint` passes because its regex only inspects bare JSX text nodes, not
ternaries inside JSX expressions — **a real blind spot in the guard**, not just
one missed string.

### F8 — Medium, adjacent: `tool`/`api` links 400 from the browser

`agent-blueprint-taxonomy` PRP 04 widened `linked_kind` to `tool`/`api` in
**three** of four call sites — the migration
(`20260805010000_autonomy_linked_kind_widen.sql`), the daemon tool
(`daemon/src/agent/tools/autonomy.ts:56`), and `/api/openclaw/action`
(`route.ts:132`) — but **not** the browser's own route. `/api/autonomy/state`'s
PATCH is still `z.enum(['skill','agent','cron'])` (`route.ts:109`), and its
`AutonomyStateRow.linked_kind` is typed just as narrowly (`route.ts:54`).
`LinkPicker` emits `tool`/`api` from the manual-entry section this very PRP
added (`LinkPicker.tsx:183`), so a human picking either gets a raw
*"Invalid body"* toast. The agent path works; the human path does not.

## Locked decisions (confirmed with the owner 2026-08-07)

1. **Prefill the composer, the human sends.** Not auto-send. Preserves PRP 07's
   hard requirement (*"a one-click action that silently starts an agent turn
   which creates projects and drafts files is exactly the kind of
   outward-moving action that needs a human's explicit confirmation"*).
   Implemented via the existing `useAskAgent()` hook, not a new mechanism.
2. **`autonomy_job_state.project_id` is the source of truth for dedupe, and
   find-or-create moves server-side** into `/api/autonomy/state`'s PATCH, where
   it is atomic. Immune to the client-load race, to renames, and to closed
   projects. The route already resolves `catalog.getJob(jobId)` for validation,
   so it derives the project name itself — the client never supplies one.
3. **Always-on jobs never render the button. A `live` job asks before
   demoting.** Reuses the drawer's existing `confirmingLive` inline-confirm
   pattern rather than inventing a new modal.
4. **The brief instructs the agent to file tasks under the project.** Without
   this the drawer's `projectStats` counter and "View project" link stay at
   zero in most runs and the feature looks half-finished. This is what makes
   the payoff visible without leaving the app.
5. **Three PRPs. F5 is explicitly out of scope.** Promoting `useAutonomyState`
   to a context provider would touch `BoardView`, `MapView`, `CoverageView`,
   `BlueprintsView` and `BlueprintDrawer` — every autonomy surface — and needs
   its own regression pass. PRP 02 removes the button's *dependence* on it
   (the phantom `refresh()` call goes away), which is the part that matters
   here; the duplicate-instance smell is filed as a follow-up, not bundled.

## Sequencing

**Land in the order 01 → 03 → 02.** The ordering is not cosmetic:

- 01 and 02 both edit `BuildJobButton.tsx`, and 02 ships a **full rewrite** of
  that file which assumes 01's `useAskAgent()` swap is already in.
- 02's rewritten component calls `t('autonomy.build.cta')`. Those keys are
  added by **03 Part B**. next-intl **throws** on a missing key — it does not
  fall back silently — so 02 before 03 is a runtime crash, not a cosmetic gap.
- 03 Part A (the link enum) is fully independent of everything and can land at
  any point.

1. **[01-chat-handoff-and-brief.md](01-chat-handoff-and-brief.md)** — F1 +
   Decision 4. Route through the existing `useAskAgent()` hook, retire the
   invented `?prefill=` param, extend `buildJobBrief()` with an explicit
   task-filing instruction, add its first unit test.
2. **[03-link-kinds-and-i18n.md](03-link-kinds-and-i18n.md)** — F8 + F7. Widen
   the browser route's link enum to match the other three call sites; add the
   `autonomy.build.*` keys PRP 07 specified; close the `i18n:lint` ternary
   blind spot that hid them (regex already dry-run: 2 hits, both the real bug,
   zero false positives).
3. **[02-build-button-hardening.md](02-build-button-hardening.md)** — F2, F3,
   F4, F6. Server-side atomic find-or-create keyed on `project_id`, status
   guards with a confirm before demoting a live job, real error surfacing via
   the drawer's existing toast path, always-on gate in both the UI and the API.

If you would rather ship one PR: land 01+03 together, then 02. Do not bundle
02 with anything ahead of it.

## Orientation for an implementer with no prior context

The whole feature is these nine files. Read them in this order before editing:

| File | What it is |
|---|---|
| `src/features/autonomy/components/board/BuildJobButton.tsx` | the button (62 lines — the entire defect surface for F1–F4, F6) |
| `src/features/autonomy/lib/job-brief.ts` | pure brief builder (47 lines, currently dead code) |
| `src/features/autonomy/components/board/JobDrawer.tsx` | renders the button at line 398 |
| `src/features/autonomy/components/board/BoardView.tsx` | owns the state hook + the `toast.error` pattern the button skips |
| `src/features/autonomy/hooks/useAutonomyState.ts` | plain hook, **not** a context — the F5 trap |
| `src/app/api/autonomy/state/route.ts` | the PATCH the button calls |
| `src/shared/hooks/useAskAgent.ts` | the correct handoff mechanism (21 lines) |
| `src/features/chat/components/ChatPanel.tsx:545-561` | the `?draft=` consumer that already exists |
| `scripts/i18n-lint.mjs` | the guard with the ternary blind spot |

Reference material: `PRPs/completed/epics/autonomy-map/07-agent-api-board-bridge.md`
is the PRP that originally specified this button — its §"Acceptance criteria"
lists items that were checked off but are not true. `docs/AUTONOMY-MAP.md`
documents the surface; `docs/PROJECTS.md` documents projects.

Local commands (all must pass before declaring done):

```bash
npm run typecheck
npm run test                 # vitest, node env, src/**/*.test.ts
npm run i18n:lint
npm run validate:autonomy    # catalog validator (CI runs it with AUTONOMY_REQUIRE_FULL_COVERAGE=1)
npm run build
```

## Verification & acceptance criteria (whole epic)

- [ ] `npm run typecheck`, `npm run test`, `npm run i18n:lint`,
      `npm run validate:autonomy` (`AUTONOMY_REQUIRE_FULL_COVERAGE=1`, both
      catalogs) and `npm run build` all pass
- [ ] Clicking "Build this job" opens `/chat` with the brief **visible in the
      composer and unsent**, cursor at the end — PRP 07's original criterion,
      now actually true
- [ ] Clicking it **twice** creates exactly one project — verified against a
      cold drawer open (click before `/api/projects` resolves), which is the
      case that fails today
- [ ] A `live` job prompts before demoting; an always-on job shows no button at
      all
- [ ] A failed PATCH (member role → 403, module disabled → 404) surfaces a
      toast and does **not** navigate
- [ ] `grep -rn "prefill" src/` returns nothing
- [ ] Linking a job to a `tool` or an `api` from `LinkPicker`'s manual section
      succeeds instead of returning 400
- [ ] `i18n:lint` flags a locale-ternary string literal (regression test for
      its own blind spot)

## What this epic cannot verify (standing gaps, same as every autonomy epic here)

- No Supabase project is reachable from this environment — the server-side
  find-or-create in PRP 02 and the widened link enum in PRP 03 are verified by
  unit test and by reading, not by a live round-trip.
- No browser — the click-through (both themes, both locales, mobile width, a
  genuine `member` session seeing no button) is scripted in each PRP but needs
  a human to watch it render.
- A real model turn actually consuming the brief and filing tasks needs
  `ANTHROPIC_API_KEY` and a running daemon; PRP 01's brief change is verified
  by snapshot test on the pure function, not by an agent's response.
