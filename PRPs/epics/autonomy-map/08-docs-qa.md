# PRP 08 — Docs, accessibility & QA

> **Status: 📝 PROPOSED — written with implementation-grade detail after
> PRPs 01-06 shipped/opened and 07 was speced.** Closing phase of the
> autonomy-map epic (see `README.md`). Corresponds to reference **E9**
> (quality) and **§10** (definition of done).
>
> **Depends on:** 01–07, all merged. **Do not start this PRP until every
> prior PR (#23–#26 merged, plus whatever PRs 05/06/07 end up as) is
> actually in `main`** — this PRP's whole job is to verify the *shipped*
> system, and running its QA matrix against an unmerged branch produces
> results that don't mean anything once other branches land on top.

## Before you start — read this

1. **Confirm real merge state first.** `git log main --oneline -20` and
   `gh pr list --state open` — do not trust the epic README's PRP table,
   it can drift. As of the session that wrote this PRP: 01-04 merged to
   `main` (PRs #23-#26), 05 open as PR #27, 06 and 07 not yet opened.
2. **This sandbox cannot reach an authenticated browser session.** Every
   prior PRP in this epic hit the same wall: Chrome cookie import fails on
   a Windows DPAPI decryption error, Edge cookie import opens an
   interactive picker with no scriptable way to complete it. PRP 05's own
   commit message documents this verbatim (`git show
   origin/epic/autonomy-map-prp-05 --stat` if you want the exact wording).
   **Do not spend time retrying either approach** — it has failed
   identically across four separate PRPs now. Two real options:
   - If your environment genuinely has a working browser + `/browse` skill
     or equivalent, use it — this PRP's whole accessibility/QA section
     needs an actual render, not a code read.
   - If not, do everything verifiable without a browser (typecheck, build,
     the validator, curl+bearer API checks, static review of focus-trap
     and `aria-*` code against the acceptance list below) and **say
     explicitly, per item, "not verified live — needs a human with a
     browser"** rather than inferring visual/interactive behavior from
     reading the component source. This epic has been consistently honest
     about that gap through PRPs 01-05; PRP 08 is where that honesty either
     gets closed out by a real pass or gets written down as the epic's
     final, permanent caveat.
3. Run `npm run validate:autonomy && npm run typecheck && npm run build &&
   npm run i18n:lint` (and the daemon's own typecheck + `npm test -w
   daemon` if PRP 07 landed) before touching docs — a docs/QA PRP built
   against a broken tree produces false QA results.
4. Same branch/PR discipline as every prior PRP: one branch, one PR at the
   end, don't merge without explicit instruction. This is the **last** PRP
   in the epic — its merge is the point where the epic README's status
   line changes from "PROPOSED" to done, so be precise in the final status
   block (see below).

## What already exists — read these before writing anything new

- **Doc shape to copy**: `docs/COMMAND-DECK.md` and `docs/FINANCES.md` —
  both are the house's "how a human turns this on and drives it" format:
  what it is → how to enable it → the model/concepts → how to operate it →
  known gaps. `docs/AUTONOMY-MAP.md` should read like a sibling to these
  two, not a novel structure.
- **The accumulated "not verified live" list is not hypothetical — it's
  already written down in three places you should pull from directly
  instead of re-deriving:**
  - PRP 05's actual commit message (`git show
    origin/epic/autonomy-map-prp-05 --stat`) — the exact browser-QA gap,
    quoted above.
  - `AGENTS.md`'s own "Known alpha gaps" section — the *pattern* every
    prior epic in this repo used to report what a live session couldn't
    verify (family-finance: calendar-sync cron unregistered, PDF fidelity,
    no second `member` user, Telegram digest untested; command-deck:
    Windows Task Scheduler registration denied from this shell, full
    click-through needs a human; multi-agent: no live model turn, no live
    Supabase RLS exercise). This PRP's docs updates append to that same
    section, in that same tone — plain admission, not hedging.
  - PRP 06 and 07's own "Before you start" sections (this epic, same
    folder) — both explicitly flag the daemon-offline path and the
    no-live-model-turn gap as things a sandboxed session likely can't
    close either.
- **The i18n-lint allowlist mechanism**: `scripts/i18n-lint.mjs` — grep it
  for how the allowlist array is shaped before checking "not in the
  allowlist" (acceptance criterion below) with a real command rather than
  eyeballing the file.
- **The catalog validator's coverage report** (PRP 02, `npm run
  validate:autonomy`) already prints per-locale prose coverage — use its
  actual output for the "licensing / no third-party prose" acceptance
  item instead of manually re-checking 165×2 fields.

## Design

### `docs/AUTONOMY-MAP.md` (new)

Sections, in this order — write each against the **actual shipped
behavior**, verified from the merged code, not from the original PRP specs
(specs describe intent; by PRP 08 the code is ground truth and may have
diverged in small ways during implementation — note any such divergence
explicitly rather than silently documenting the spec instead of reality):

1. **What it is and who it's for** — the business module, off by default,
   what question it answers that `/deck` and `/capabilities` don't.
2. **Turning it on** — Settings → Módulos, the `business` / `family`
   modes, what `family` does today (reserved, not built — link to PRP 01's
   `ReservedModeNotice` component by name).
3. **The model** — departments, groups, the 4 stages, the 3 autonomy
   levels, and **the always-on distinction stated plainly**, with the note
   that 28 of 165 jobs have no stage and why every count on screen says
   which it includes. Cite the actual verified totals table from PRP 02's
   spec (94/35/36, 137/28, 78 skills, 7 departments) since those are now
   real, checked numbers, not projections.
4. **Status, notes and the evidence rule** — why `live` distinguishes
   evidenced from self-reported (cite the actual 422 behavior from
   `/api/autonomy/state`'s PATCH handler, PRP 04), what the progress
   counter means.
5. **Linkage** — how a job connects to a real skill/agent/cron via
   `LinkPicker` (PRP 06), why suggestions are never auto-applied, the
   documented staleness of `linkedLabel` for members, and the drift
   signal in `CoverageView.tsx`.
6. **Operating it as an agent** — the three `/api/openclaw/action` cases
   with real example payloads (copy the exact zod shapes from PRP 07's
   implementation, not the speculative ones from the PRP spec), the
   `autonomy-map` skill, the module-disabled 404 behaviour. Written for
   the agent reading `AGENTS.md`, matching its table style exactly (a row
   per capability, "You want to / Do this" format).
7. **The catalog** — where it lives, that it is repo content not database
   rows, how to change a description (edit `copy.{es,en}.json` → run
   `npm run validate:autonomy` → PR), and the rule that changing a job
   **id** is breaking and needs a mapping note (PRP 02's re-import
   section).
8. **Maintenance** — the orphan-row query (a job id vanishing from the
   catalog while `autonomy_job_state` still references it — give the
   actual SQL), how to read `autonomy_job_events`, what to do when a
   linked artifact is renamed.
9. **What this is not** — no MAP view yet, no custom jobs, no dashboards;
   and the licensing statement: the structure is derived from a public
   reference, **all shipped prose is ours** (D3), and
   `docs/skilltree-reference/` is a build-time brief that should not be
   deployed to a client (this is a real operational risk — check whether
   this folder should be added to `.gitignore` or a deploy-exclusion list
   now that the epic is closing, and say explicitly in the PR whether you
   did or didn't, since leaving reference material with unclear licensing
   in a repo that gets cloned per client is exactly the risk D3 exists to
   close).

### Repo manual updates

- `AGENTS.md` — add `/autonomia` to the routes list in the "Surfaces"
  paragraph; add rows to the "How YOU operate each module" table for
  `query_jobs`, `update_job_status`/`link_job`, and the module-check
  pattern (mirror the existing finances/calendar rows' style exactly —
  one line, imperative, pointing at the doc). Mention the module in the
  first-run optional-wiring list (item 4's bullet list, alongside
  Calendar/Todoist/Brain/Finances). **Append to "Known alpha gaps"** —
  do not rewrite the existing gaps, add new bullets in the same voice,
  covering whatever this epic could not verify live (browser QA chief
  among them, plus anything PRP 07 couldn't confirm without a live model
  turn or a live daemon).
- `README.md` — one line, wherever the top-level surface list lives.
- `PRPs/README.md` — add the epic row to the epics table; **move the
  folder from `PRPs/epics/autonomy-map/` to
  `PRPs/completed/epics/autonomy-map/`** — but only after this PRP's own
  PR is merged, not as part of this PR (the folder still needs to be
  `PRPs/epics/` while this PR itself is in review, or the review has
  nothing to point at). Note the move as a followup instruction in this
  PRP's own PR description instead of doing it prematurely.
- `docs/skilltree-reference/README.md` — the brief-not-shipped-content
  note from PRP 03, plus a pointer to `docs/AUTONOMY-MAP.md` and to the
  MAP spec as the input for the deferred MAP epic.
- `daemon/README.md` — the three new tools + the `autonomy-map` skill, if
  PRP 07 landed.

### Accessibility pass (reference §6 — the original fails these)

Test against the **actual shipped component names** from PRP 05
(`StageRibbon`, `LaneRail`, `LaneRow`, `AlwaysOnBand`, `JobCard`,
`EmptyCell`, `Pips`, `DepartmentTabs`, `Headline`, `Legend`, `BoardSearch`,
`Ladder`, `JobDrawer`, `BoardView` — all under
`src/features/autonomy/components/board/`) plus PRP 06's `LinkPicker` if
merged:

| Requirement | What to verify | Where to look first |
|---|---|---|
| Node/lane states distinguishable **without fill or colour alone** | Each autonomy lane has an icon + text label; each job's status has a shape/label, not just a coloured dot. Verify in greyscale | `JobCard`, `Legend` |
| Contrast | Every lane's text on its fill, both themes, ≥ 4.5:1 for body and 3:1 for large. **The autonomous lane is the risk** — it's the darkest of the three explicit dark-theme override values PRP 05 added (`--autonomy-lane-3`) | `src/app/globals.css`'s `--autonomy-lane-*` block |
| Keyboard reachable, visible focus | Tab through: department tabs → search → every card → expand → drawer trigger → drawer → every control → close. No focus trap outside the drawer, no invisible tab stops (dimmed cards from `BoardSearch` must be removed from the order, PRP 05's commit message claims `aria-hidden` + tab-order removal — **verify this claim against the actual code**, don't take the commit message's word for it) | `BoardSearch`, `JobCard` |
| Drawer focus trap + Escape | Focus enters `JobDrawer`, cycles inside it, Escape closes, focus returns to the invoking card. PRP 05's commit message claims this is implemented — **read the actual `JobDrawer.tsx` focus-trap code and, if a browser is available, actually test it**; a claim in a commit message is not verification | `JobDrawer` |
| `prefers-reduced-motion` | Accordion (`JobCard`), drawer slide (`JobDrawer`) and any stagger become instant. Nothing animates | both, plus any CSS transition classes they use |
| Semantics | Lanes are labelled regions; `Ladder` is an ordered list (`<ol>`, per PRP 05's commit message — verify); the board is not a `<table>` pretending to be a grid or vice versa; `Headline`'s computed counts have an accessible name stating their scope | `Ladder`, `Headline` |
| Zoom | 200% browser zoom at 1280px does not clip the board or the drawer | full board |

**If a browser is genuinely unavailable in your environment**: do the
static half of every row above (read the actual code, confirm the claims
in PRP 05's commit message are real, not just claimed) and mark the
dynamic half ("actually renders correctly," "actually traps focus when a
real Tab key is pressed") as unverified in this PRP's PR description,
itemized exactly like this table, not folded into one generic disclaimer.

### QA matrix (run it, record it in the PR)

**Roles** owner / admin / member × **themes** light / dark × **locales**
es / en × **widths** 1440 / 900 / 390.

Spot-checks that must be in the run, because each one is a bug the design
anticipates or a gap already known from prior PRPs in this epic:

1. Module **off** on a fresh state: no nav entry, route redirects, APIs
   404 — including bearer (`curl` the bearer path directly, this one
   doesn't need a browser). Nothing else in the app changed.
2. Per-department counts read off the screen against chart-spec §8's
   table, all 7 departments. **This is the check that catches the
   source's original bug** — Sales 19/3/4 · Deals 19/4/5 · Marketing
   18/5/4 · Operations 11/7/5 · Intelligence 12/4/5 · Customer 5/6/7 ·
   Back Office 10/6/6 (autonomous/assisted/manual per department, from
   PRP 02's spec table — these are the actual verified totals, use them
   as the literal expected numbers, not an approximation).
3. All 28 always-on jobs visible, in `AlwaysOnBand`, none under a stage
   column.
4. A `live` job with no link: the confirm appears (`JobDrawer`'s
   `confirmingLive` state per PRP 05), the counter separates it
   (`CoverageView` / `Headline`).
5. Daemon stopped (or `OPENCLAW_GATEWAY_TOKEN` pointed somewhere
   unreachable): `LinkPicker` degrades honestly per PRP 06's
   `daemonOffline` handling; the board still renders; linked labels still
   show (`GET /api/autonomy/state` returns `linkedLabel` independent of
   live daemon reachability, per PRP 06's design — verify this is actually
   true, not just intended).
6. Member: sees everything, edits nothing, gets 403 from the API
   directly (curl-testable without a browser: PATCH `/api/autonomy/state`
   with a member session cookie, or skip the cookie entirely and confirm
   401).
7. Deep link with `?dept=&job=`, in a fresh tab, both locales — this
   exercises `useAutonomyParams` (PRP 01) end to end.
8. A locale with missing prose (temporarily delete a key from
   `copy.es.json`, don't commit it): the `en` fallback is visible, not
   blank — per PRP 02's locale-resolution design. Revert the deletion
   before committing anything.
9. Reduced motion + greyscale + keyboard-only, one full pass — the
   accessibility table above, executed rather than just read.
10. Desktop (Tauri) build: the surface works with **no browser session**
    — every read went through an API route (`AGENTS.md` conventions,
    verify no `supabase.from()` call exists anywhere under
    `src/features/autonomy/` — grep for it, this is a fast, real check
    even without building the desktop app). If the actual `cargo build`
    can't be run in this session (every prior epic in this repo has hit
    this same limitation — see `AGENTS.md`'s "Known alpha gaps"), say so
    rather than claiming it.
11. **The daemon side, if PRP 07 landed**: `npm test -w daemon` clean;
    if a live model connection is available, real chat turns for
    `query_jobs`/`update_job_status`/`link_job` including both failure
    paths (422 evidence rule, invalid link ref); if not, say so and rely
    on the standalone tool-registration check PRP 07's own acceptance
    criteria describe.

### Honest reporting — this epic's final gap list

Whatever cannot be verified live in this session goes into
**both** `AGENTS.md`'s "Known alpha gaps" section **and** the epic
README's final status block (see Files below), itemized rather than
summarized. Based on the pattern already established across PRPs 01-05,
expect at minimum:

- The full browser click-through (search dimming, drawer focus trap,
  keyboard nav, both themes rendered) — blocked by the DPAPI/interactive-
  picker sandbox limitation documented since PRP 01.
- A genuine second `member`-role user exercising the read-only board live
  (same gap the multi-agent epic has for its own permission logic —
  code-verified, not session-verified).
- The Tauri desktop build for this specific surface (same gap every prior
  epic in this repo reports — `cargo build` untested on a clean machine).
- If PRP 07 landed: a real agent chat turn exercising the three new
  daemon tools, and the Telegram/voice channels are irrelevant here but
  worth confirming they weren't accidentally required by anything this
  epic touched.

Do not let this list shrink for the sake of a cleaner-looking PR — a false
"verified" here is strictly worse than an honest gap, per this epic's
practice through every prior phase.

## Files

- `docs/AUTONOMY-MAP.md` — new.
- `AGENTS.md`, `README.md`, `PRPs/README.md`, `daemon/README.md`,
  `docs/skilltree-reference/README.md` — updates.
- `PRPs/epics/autonomy-map/README.md` — final status block: status line
  changed from "📝 PROPOSED" to done, a real account of what shipped
  (link every merged PR number), what QA changed along the way (any bug
  found and fixed during this pass — expect some, a11y/responsive work
  reliably surfaces at least a few), and the itemized "not verified here —
  needs the owner" list from the section above.
- Fixes found during the pass — expected to be non-trivial in number,
  since this is the first PRP in the epic with a chance to catch anything
  PRPs 01-07's per-phase verification missed by construction (each prior
  PRP verified its own slice; this is the first end-to-end look).

## Acceptance criteria

- [ ] `docs/AUTONOMY-MAP.md` exists with all nine sections, written against
      the actual shipped code (not the original PRP specs), and a reader
      who has never seen the feature can turn it on, understand the
      always-on distinction, and drive it from chat using only that
      document.
- [ ] Every row of the accessibility table has an explicit verified/
      not-verified mark, not a blanket claim.
- [ ] The full QA matrix run, with all eleven spot-checks passing or
      explicitly listed as unverifiable and why — matching the "Honest
      reporting" section's itemized style, not a generic disclaimer.
- [ ] Every item in the epic README's "Epic-level acceptance" list checked
      off or explicitly marked as a known, documented gap.
- [ ] Every risk in reference §9 has a confirmed mitigation or a written
      statement of why it doesn't apply here (job reconciliation, for
      instance, does not — there were no existing jobs, confirmed in
      Phase 0).
- [ ] Licensing resolved and stated in writing: no third-party prose
      ships; `npm run validate:autonomy`'s provenance check passes; an
      explicit decision recorded on whether
      `docs/skilltree-reference/` needs a deploy-exclusion.
- [ ] `npm run typecheck` (app + daemon if 07 landed), `npm run build`,
      `npm run i18n:lint`, `npm test -w daemon` (if applicable),
      `npm run validate:autonomy` — all clean.
- [ ] The i18n-lint allowlist (`scripts/i18n-lint.mjs`) does **not**
      contain the autonomy feature folder — verify with the actual lint
      run, not by reading the allowlist array.
- [ ] `AGENTS.md`'s "Known alpha gaps" section has new, itemized bullets
      for this epic's real gaps — not folded into an existing bullet, not
      omitted for looking unfinished.

## Verification

The QA matrix above, executed and recorded in the PR description item by
item. Then the epic README's status block rewritten from "PROPOSED" to a
real account of what shipped, what QA changed along the way, and what the
owner still needs to check — matching the shape the family-finance and
command-deck epics use in their own completed-epic READMEs (read one of
those for the exact tone/format before writing this one).

## Out of scope

The MAP view and its own QA. Custom jobs. Any performance budget beyond
"the board renders 165 cards without jank" — the original ships 220
twinkling divs and we ship none. Moving the epic folder to
`PRPs/completed/epics/` (documented as a followup in this PR's
description, executed only after this PR itself merges).
