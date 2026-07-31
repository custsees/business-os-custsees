# PRP 08 — Docs, accessibility & QA

> **Status: 📝 PROPOSED.** Closing phase of the autonomy-map epic (see
> `README.md`). Corresponds to reference **E9** (quality) and **§10**
> (definition of done).
>
> **Depends on:** 01–07.

## Goal

Make the feature real for a human who wasn't in the room: document it, hold it
to the accessibility bar the original does not meet (reference §6), and QA it
across both themes, both locales, three widths and all three roles. Then update
the repo's own operating manual so the next agent knows this surface exists and
how to drive it.

## Inputs

- `CLAUDE_CODE_BUILD_REFERENCE.md` **§6** (accessibility — the explicit list of
  what the original does badly), **§10** (definition of done), **§9** (risks,
  each of which needs its mitigation confirmed).
- Epic `README.md` — the "Epic-level acceptance" list is the QA script.
- `docs/COMMAND-DECK.md` and `docs/FINANCES.md` as the house shape for a
  surface doc.

## Design

### `docs/AUTONOMY-MAP.md` (new)

Sections, in this order:

1. **What it is and who it's for** — the business module, off by default, what
   question it answers that `/deck` and `/capabilities` don't.
2. **Turning it on** — Settings → Módulos, the `business` / `family` modes,
   what `family` does today (reserved, not built).
3. **The model** — departments, groups, the 4 stages, the 3 autonomy levels,
   and **the always-on distinction stated plainly**, with the note that 28 of
   165 jobs have no stage and why every count on screen says which it includes.
   This is the section that prevents the source's counting bug from being
   re-introduced by a future contributor.
4. **Status, notes and the evidence rule** — why `live` distinguishes evidenced
   from self-reported, and what the progress counter means.
5. **Linkage** — how a job connects to a real skill/agent/cron, why suggestions
   are never auto-applied, the documented staleness of `linked_label` for
   members, and the drift signal.
6. **Operating it as an agent** — the three `/api/openclaw/action` cases with
   payloads, the `autonomy-map` skill, the module-disabled 404 behaviour.
   Written for the agent reading `AGENTS.md`, matching its table style.
7. **The catalog** — where it lives, that it is repo content not database rows,
   how to change a description (edit JSON → run the validator → PR), and the
   rule that changing a job **id** is breaking and needs a mapping note.
8. **Maintenance** — the orphan-row query, how to read `autonomy_job_events`,
   what to do when a linked artifact is renamed.
9. **What this is not** — no MAP view yet, no custom jobs, no dashboards; and
   the licensing statement: the structure is derived from a public reference,
   **all shipped prose is ours** (D3), and `docs/skilltree-reference/` is a
   build-time brief that should not be deployed to a client.

### Repo manual updates

- `AGENTS.md` — add the surface to the routes list; add three rows to the
  "How YOU operate each module" table (`query_jobs`, `update_job_status` /
  `link_job`, and the module check); mention the module in the first-run
  optional-wiring list. Note in "Known alpha gaps" whatever this epic could not
  verify live.
- `README.md` — the surface, one line, in whatever list enumerates them.
- `PRPs/README.md` — add the epic to the epics table; move the folder from
  `PRPs/epics/` to `PRPs/completed/epics/` **only when the whole epic is done**,
  per the folder convention.
- `docs/skilltree-reference/README.md` — the note from PRP 03 (brief, not
  shipped content) plus a pointer to `docs/AUTONOMY-MAP.md` and to the MAP spec
  as the input for the deferred epic.
- `daemon/README.md` — the new tools + skill.

### Accessibility pass (reference §6 — the original fails these)

| Requirement | What to verify |
|---|---|
| Node/lane states distinguishable **without fill or colour alone** | Each autonomy lane has an icon + text label; each job's status has a shape/label, not just a coloured dot. Verify in greyscale |
| Contrast | Every lane's text on its fill, both themes, ≥ 4.5:1 for body and 3:1 for large. The autonomous lane is the risk |
| Keyboard reachable, visible focus | Tab through: department tabs → search → every card → expand → "más detalle" → drawer → every control → close. No focus trap outside the drawer, no invisible tab stops (dimmed cards must be removed from the order) |
| Drawer focus trap + Escape | Focus enters the drawer, cycles inside it, Escape closes, focus returns to the invoking card |
| `prefers-reduced-motion` | Accordion, drawer slide and any stagger become instant. Nothing animates |
| Semantics | Lanes are labelled regions; the ladder is an ordered list; the board is not a `<table>` pretending to be a grid or vice versa; the progress counter has an accessible name stating its scope |
| Zoom | 200% browser zoom at 1280px does not clip the board or the drawer |

### QA matrix (run it, record it in the PR)

**Roles** owner / admin / member × **themes** light / dark × **locales** es / en
× **widths** 1440 / 900 / 390.

Spot-checks that must be in the run, because each one is a bug the design
anticipates:

1. Module **off** on a fresh state: no nav entry, route redirects, APIs 404 —
   including bearer. Nothing else in the app changed.
2. Per-department counts read off the screen against chart-spec §8's table, all
   7 departments. **This is the check that catches the source's bug.**
3. All 28 always-on jobs visible, in the band, none under a stage column.
4. A `live` job with no link: the confirm appears, the counter separates it.
5. Daemon stopped: the link picker degrades honestly; the board still renders;
   linked labels still show.
6. Member: sees everything, edits nothing, gets 403 from the API directly.
7. Deep link with department + job, in a fresh tab, both locales.
8. A locale with missing prose (temporarily delete a key): the fallback is
   visible, not blank.
9. Reduced motion + greyscale + keyboard-only, one full pass.
10. Desktop (Tauri) build: the surface works with **no browser session** —
    every read went through an API route (`AGENTS.md` conventions). If this
    can't be built in the session, say so rather than claiming it.

### Honest reporting

Whatever cannot be verified live in the implementing session goes in the epic
README's "Not verified here — needs the owner" section, following the
family-finance and command-deck precedent. Candidates, predictable now:
the Tauri desktop build, a genuine `member` session if no second user exists,
and any daemon-dependent path if no daemon is running.

## Files

- `docs/AUTONOMY-MAP.md` — new.
- `AGENTS.md`, `README.md`, `PRPs/README.md`, `daemon/README.md`,
  `docs/skilltree-reference/README.md` — updates.
- `PRPs/epics/autonomy-map/README.md` — final status block: what shipped, what
  QA changed, what wasn't verified.
- Fixes found during the pass (expected to be non-trivial in number; a11y and
  responsive work always is).

## Acceptance criteria

- [ ] `docs/AUTONOMY-MAP.md` exists with all nine sections, and a reader who
      has never seen the feature can turn it on, understand the always-on
      distinction, and drive it from chat using only that document.
- [ ] Every row of the accessibility table verified, by doing it, not by
      inspection.
- [ ] The full QA matrix run, with all ten spot-checks passing or explicitly
      listed as unverifiable and why.
- [ ] Every item in the epic README's "Epic-level acceptance" list checked off.
- [ ] Every risk in reference §9 has a confirmed mitigation or a written
      statement of why it doesn't apply here (job reconciliation, for instance,
      does not — there were no existing jobs).
- [ ] Licensing resolved and stated in writing: no third-party prose ships;
      the provenance check in the validator passes.
- [ ] `npm run typecheck` (app + daemon), `npm run build`, `npm run i18n:lint`,
      `npm test -w daemon`, `npm run validate:autonomy` — all clean.
- [ ] The i18n-lint allowlist does **not** contain the autonomy feature folder.

## Verification

The QA matrix above, executed and recorded in the PR description. Then the
epic README's status block rewritten from "PROPOSED" to a real account of what
shipped, what QA changed along the way, and what the owner still needs to check
— matching the shape the family-finance and command-deck epics use.

## Out of scope

The MAP view and its own QA. Custom jobs. Any performance budget beyond "the
board renders 165 cards without jank" — the original ships 220 twinkling divs
and we ship none.
