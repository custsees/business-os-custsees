# PRP 05 — CHART view

> **Status: 🟡 IMPLEMENTED, PR #27 open (not yet merged) — needs a live
> browser check before merging, more than any other PRP so far in this
> epic.** Fifth phase of the autonomy-map epic (see `README.md`). The
> release-1 payload: this is the screen the epic exists for.
>
> **Verified**: `npm run validate:autonomy`, `npm run typecheck`,
> `npm run build`, `npm run i18n:lint` all clean; all 66 assigned lucide icon
> names confirmed to resolve against the installed package; no
> `dangerouslySetInnerHTML` or leftover debug statements. **Not verified**:
> anything about how it actually renders. This sandbox had no path to an
> authenticated browser session — Chrome cookie import failed on a Windows
> DPAPI error, Edge cookie import opens an interactive picker with no
> scriptable completion, and no credentials were on hand. Search dimming, the
> drawer's focus trap (Tab-cycle, Escape, return-focus-on-close), the ladder
> rendering correctly per autonomy level, both themes (specifically whether
> the lane ramp reads darker in dark mode, which required hand-picked
> overrides since the ordinary card tokens don't preserve that order), and
> both locales are all unverified by eye. Strict TypeScript and a clean
> production build are real signal, but they are not the same as watching it
> render — this is the one PRP in the epic so far worth a real click-through
> before trusting it.
>
> **Depends on:** 01 (shell), 02 (catalog), 04 (status + notes).
> **Blocks:** 06, 08. Reads whatever prose 03 has landed.

## Goal

The board: a matrix of **autonomy level (3 rows) × rollout stage (4 columns)**
where each cell holds job cards, clicking a card expands it inline, and "more
detail" opens a drawer whose hero component is the **ladder**. Rebuilt in this
app's design system, in both locales, both themes, with the always-on jobs
handled honestly instead of the way the source handles them.

## Inputs (cite these sections, not "see the spec")

- `docs/skilltree-reference/skilltree-reference/skilltree_chart_rebuild_spec.md`
  — **§2** (the shared column template that guarantees alignment), **§4**
  (three lanes, the darkness=machine-ownership encoding, empty-cell mark),
  **§5** (stage ribbon + the `pips` widget), **§6** (card anatomy, the two
  separated interactions), **§7** (drawer anatomy + the per-autonomy
  show/hide matrix + the ladder), **§9** (chrome: tabs, headline, legend,
  search-by-dimming).
- Screenshots: `screenshots/01-board-sales.png` (whole board),
  `11-stage-ribbon.png`, `12-lane-rail.png`, `13-card-collapsed.png`,
  `14-empty-cell.png`, `15-card-expanded.png`, `16/17/18-drawer-*.png`,
  `19-search-dim.png`, `20-drawer-ladder.png`.
- `CLAUDE_CODE_BUILD_REFERENCE.md` **§5.1** (the view contract), **§6**
  (token mapping + accessibility), **§11.5** (match the behaviour and the
  meaning of the encoding; do not port the code).
- Epic `README.md` — D11 (design), and the invariants about always-on jobs and
  department colour.

## Design

### Token mapping (reference §6.1 — record it, don't paste theirs)

| Original | Ours | Note |
|---|---|---|
| `--bg` / `--surf` / `--line` | `bg-background` / `bg-card` / `border-border-subtle` | existing semantic tokens, both themes already |
| `--ink` / `--ink2` / `--ink3` | `text-foreground` / `text-muted` / `text-muted/60` | |
| `--mid` (assisted lane fill) | `bg-card-hover` | |
| `--charcoal` (autonomous lane fill) | **new token** `--autonomy-lane-3` | must be darker than `bg-card-hover` in light theme **and** in dark theme, where the source's near-black stops working. Dark theme inverts the ramp's *contrast*, never its *order* |
| 7 department hexes | **new tokens** `--dept-sales` … `--dept-back-office` | the only genuinely new colours (§6.2). Seeded from the catalog's `color` field |
| dot-grid background, Plus Jakarta Sans, glass/shadow stack | **dropped** | our surface language wins (§6, D11) |

**The three relationships that must survive** (§6.3 — this is what is being
preserved, not the hexes):

1. Lanes read progressively **darker** as autonomy rises. Verify in both
   themes; a dark theme that flattens the ramp has lost the encoding.
2. Department colour marks **which department**, never **what state**. It
   appears on the tab, the headline and the drawer eyebrow — never on a card
   to mean status.
3. The ladder is the hero. Build it well (§7, and chart-spec §7's own note).

### Layout — the alignment guarantee, not the pixel value

Chart-spec §2: the board is a stack of independent grids sharing one column
template. Reproduce **the guarantee**:

```
grid-template-columns: <rail> repeat(4, minmax(0, 1fr))
```

shared by the ribbon and all three lanes, `rail` a single CSS variable
(`--autonomy-rail: 11.75rem`, the source's 188px in our rem scale). One
variable, four consumers — that is what keeps the columns aligned when the
rail changes. `minmax(0, 1fr)` rather than `1fr` because long job names in
Spanish will otherwise blow out a column.

Responsive (the source is desktop-only and it shows):

| Width | Layout |
|---|---|
| ≥ 1024px | full matrix as above |
| 768–1023px | rail collapses to an icon + count; stage columns stay 4 |
| < 768px | **stacked by lane**: each autonomy lane becomes a section, stages become labelled sub-headings within it. The matrix is not readable at phone width and pretending otherwise produces a horizontal scroll nobody uses |

The mobile fallback is a real deliverable, not a media-query afterthought —
`/deck` and `/finanzas` both work on a phone and this must too.

### Lanes (§4)

Three sections, ordered manual → assisted → autonomous top to bottom (the
source's order; it reads as a ramp). Each lane rail carries: icon, name, one-
line description, and a **job-count pill**. The count includes always-on jobs
for the manual lane and the pill says so on hover/focus — §3's trap, closed at
the point where a human would otherwise miscount.

Empty intersections render a placeholder mark (§4, `14-empty-cell.png`), never
a blank cell. The source's 45° hairline texture on autonomous cells is
optional; if dropped, the autonomous lane still must read as the darkest.

### The always-on band (an explicit deviation from the source)

28 jobs have no wave. The source distributes them across the four stage columns
of the human-led lane, which reads as a stage assignment they do not have —
the implicit lie behind reference §9's "always-on jobs" risk.

Ours: inside the manual lane, a **full-width band spanning all four stage
columns**, labelled `Siempre activo · sin etapa` / `Always on · no stage`,
holding all 4 of that department's always-on jobs, above the staged manual
jobs. Cards there show an `Ongoing` chip and no pips (§6's "same component,
different data"). No always-on job is ever rendered inside a stage column.

### Stage ribbon (§5)

Four fixed stage headers plus the rail corner (`ORDEN DE DESPLIEGUE / primero →
último`). Each header carries the 4-segment `pips` meter with the first *n*
filled. Build `<Pips n={wave} />` as one component — §5 notes the same widget
appears on headers, cards and in the drawer, and three copies of it is how they
drift.

### Job card (§6)

```
<JobCard>                          ← button, the click target
  ├── icon (lucide, 20px)
  ├── name
  ├── meta chip: "1 · Foundation" + <Pips/>   | "Ongoing" for always-on
  ├── status dot                              ← from PRP 04
  └── chevron (rotates when open)
<JobCardBody>                      ← height-animated, respects prefers-reduced-motion
  ├── what_it_does
  ├── skills chips  | "Una persona es dueña de esto" for always-on
  └── "Más detalle →"              ← opens the drawer
```

Two interactions stay **separate** (§6): the head toggles inline expansion
(accordion — one open at a time, per department); "más detalle" opens the
drawer. Do not collapse them into one.

Icons: the source names 38 SVGs; §8 says any 20px line set substitutes. Map
each job to a lucide icon in the catalog (`catalog.json` gains an `icon` field,
a PRP 02 addendum) — a hardcoded switch in the component is how this becomes
unmaintainable at 165 entries.

**Status is shown by a dot + a text label, never colour alone** (§6
accessibility) — and never in a department colour.

### Detail drawer (§7)

Right-docked, ~420px, `Modal`-adjacent but a drawer: scrim closes it, Escape
closes it, **focus is trapped**, focus returns to the invoking card. Sections
show/hide by autonomy level per chart-spec §7's matrix, reproduced exactly:

| Section | manual | assisted | autonomous |
|---|---|---|---|
| REEMPLAZA A | staged only | ✓ | ✓ |
| QUÉ HACE | ✓ | ✓ | ✓ |
| POR QUÉ SIGUE SIENDO HUMANO | ✓ | — | — |
| LA ESCALERA | staged only | ✓ | ✓ |
| SKILLS | "una persona es dueña de esto" | "skills que asisten" | "skills" |
| HERRAMIENTAS / CÓMO EJECUTARLO | staged only | ✓ | ✓ |
| **TU ESTADO** (status + notes) | ✓ | ✓ | ✓ | ← ours, PRP 04 |
| **IMPLEMENTADO POR** | ✓ | ✓ | ✓ | ← ours, PRP 06 stub |

One template, per-section visibility — §7's own design, and it is right.
Section labels use the source's move worth stealing (§3): tiny uppercase
tracked labels in `text-muted`; that is what makes the drawer read as a spec
sheet. Implement it as a token-based `<DrawerLabel>`, not inline styles.

The drawer footer replaces the source's "Book a call" with our own next
action (PRP 07's "build this job", stubbed here as disabled).

### The ladder (§7 — build this well)

Vertical three-rung timeline, Manual → Assisted → Autonomous, with the rung
matching `job.autonomy` marked `AHORA` / `NOW` and emphasised, the others
dimmed. Accessible: the current rung is conveyed by text (the badge), not by
emphasis alone; the whole thing is a `<ol>` so a screen reader gets the
sequence.

### Chrome (§9)

- **Department tabs** — 7 text tabs, active one underlined in that
  department's accent, swapping the board only. Drives `?dept=` (PRP 01's
  param), so the board is deep-linkable per reference §5.3.
- **Headline** — `{Departamento} · el despliegue de IA` plus a generated
  summary sentence with the numbers bolded. **Generate the numbers from
  `getCounts()`**, never author them — the source authored them and got three
  of seven departments wrong.
- **Legend** — three swatches using the exact lane fills, so it is
  self-documenting.
- **Search — dims, never filters** (§9). Non-matches drop to low opacity and
  lose pointer events so the grid never reflows. Match against name +
  description + group. Ours adds: dimmed cards get `aria-hidden` and are
  removed from the tab order, otherwise keyboard users tab through invisible
  cards — a bug the source has and we should not inherit.
- View switcher: **omit entirely** in release 1. A MAP tab that does nothing is
  worse than no tab (epic README, non-goals).

### Deep links (§5.3)

`?view=board&dept=sales&job=sales--icp-definition` restores department, opens
that card and its drawer. Unknown `dept`/`job` degrade to defaults silently —
a stale bookmark should land on the board, not an error.

## Files

- `src/features/autonomy/components/board/BoardView.tsx` — new (grid host).
- `.../board/StageRibbon.tsx`, `LaneRail.tsx`, `LaneRow.tsx`, `AlwaysOnBand.tsx`,
  `JobCard.tsx`, `Pips.tsx`, `EmptyCell.tsx` — new.
- `.../board/JobDrawer.tsx`, `.../board/Ladder.tsx`, `.../board/DrawerLabel.tsx` — new.
- `.../board/DepartmentTabs.tsx`, `Headline.tsx`, `Legend.tsx`, `BoardSearch.tsx` — new.
- `src/features/autonomy/lib/board-model.ts` — new: catalog + state → the
  `(autonomy, wave)` cell map, pure and unit-checkable.
- `src/features/autonomy/data/catalog.json` — add `icon` per job (PRP 02 addendum).
- `src/app/globals.css` — the two new token groups (lane ramp, 7 department accents).
- `src/messages/{es,en}.json` — `autonomy.board.*`.

## Acceptance criteria

- [ ] All 7 departments render. Per-department totals match reference §3
      exactly, and per-department × autonomy matches chart-spec §8's table
      (Sales 19/3/4 … Back Office 10/6/6) — **read off the screen**, not the
      validator.
- [ ] The headline's numbers are computed; changing a filter or the catalog
      changes them.
- [ ] All 28 always-on jobs appear, in the band, with `Ongoing` chips and no
      pips. **No always-on job appears inside a stage column.**
- [ ] Ribbon and all three lanes stay column-aligned when the rail width
      variable is changed to a different value.
- [ ] Empty intersections show the placeholder mark.
- [ ] Lanes read progressively darker with rising autonomy in **both** themes.
- [ ] No department colour is used to encode status anywhere.
- [ ] Card accordion: opening one closes the other; "más detalle" opens the
      drawer without toggling the accordion.
- [ ] Drawer sections match chart-spec §7's matrix for one job of each autonomy
      level; the ladder marks the correct rung with a text badge.
- [ ] Drawer traps focus, closes on Escape and on scrim click, and returns
      focus to the card that opened it.
- [ ] Search dims without reflow; dimmed cards are not tabbable.
- [ ] Deep link with `dept` + `job` restores the board, card and drawer; a
      bogus id degrades gracefully.
- [ ] < 768px renders the stacked-by-lane layout with no horizontal page scroll.
- [ ] Status and notes from PRP 04 are visible and editable in the drawer for
      owner/admin, visible and read-only for member.
- [ ] Both locales, both themes; `npm run i18n:lint` clean.
- [ ] `npm run typecheck`, `npm run build` clean.

## Verification

1. Click every department tab and count the cards in each lane against
   chart-spec §8's table. This is the check that catches the source's bug.
2. Compare against `screenshots/01-board-sales.png` for *structure and
   proportion* — not colour; ours deliberately differs.
3. Keyboard-only pass: tab to a card, Enter to expand, reach "más detalle",
   Escape out, confirm focus lands back on the card.
4. Both themes × both locales × three widths (1440 / 900 / 390).
5. `prefers-reduced-motion: reduce` — accordion and drawer transition
   instantly, nothing animates.

## Out of scope

Linkage to real skills/agents/crons (PRP 06 — the drawer ships that section as
a disabled stub). Agent actions and "build this job" (07). The MAP view and any
view switcher. Custom jobs. A dashboards view.
