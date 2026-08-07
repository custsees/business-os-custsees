# PRP 28 — Autonomy Board: "Fully autonomous" lane is unreadable in both themes

> **Status: ✅ IMPLEMENTED (2026-08-06).** Both phases landed on
> `fix/autonomy-board-autonomous-lane-contrast`: the dark-mode
> `--autonomy-lane-3` token and the `LaneRow.tsx` token-scoping fix.
> Verified: `npm run typecheck`, `npm run i18n:lint`, `npm run build` all
> clean. **Not verified: live browser rendering** — two `/browse` attempts
> both hit `/autonomia` redirecting to `/login` (session-gated route) with
> no way to authenticate headlessly (DPAPI cookie import from an installed
> browser fails in this environment, the same wall prior sessions in this
> repo have hit). See "Known gaps" — this is the one thing a human with a
> logged-in browser should confirm before calling this fully done.

## Problem

`/autonomia` defaults to the Board view (`view=board`); `dept=operations` just
filters it to one department. The Board renders three horizontal lanes —
manual / assisted / **autonomous** — and the third lane is broken in both
themes:

- **Dark theme**: the lane visually disappears into the page. It doesn't read
  as "readable but ugly" — it reads as an empty black hole where a section
  should be.
- **Light theme**: the lane's job cards render, but their content is
  essentially invisible — near-black text on a near-black card.

This isn't Operations-specific. The lane is rendered by shared components
(`LaneRow.tsx`, `JobCard.tsx`) used identically for every department and for
the unfiltered all-departments board — every department's autonomous lane has
the same problem.

## Root cause

The "Fully autonomous" lane is *intentionally* the darkest of the three lanes
— `globals.css`'s own comment calls it "autonomous — darkest, both themes"
(line 138), encoding "darkness = machine ownership" per the original
`autonomy-map` epic's chart spec. That part is working as designed. Two real
bugs sit on top of it:

### Bug 1 — dark theme: the lane's fill nearly equals the page background

```
--background:       #09090b   (globals.css:164, .dark)
--autonomy-lane-3:   #0a0a0c   (globals.css:257, .dark)
```

One hex step apart. `LaneRow.tsx` paints the whole lane `<section>` with
`background: var(--autonomy-lane-3)` — against a page background that's
functionally the same color, the section has no visible boundary. Individual
job cards *are* slightly distinguishable (see below), but the lane's rail
column, the gaps between cards, and the section's own border
(`border-border-subtle`, which in dark mode is `rgba(255,255,255,0.04)` — too
faint to matter against near-identical fills) all vanish. The result reads as
a black void with a few slightly-less-black rectangles floating in it.

### Bug 2 — light theme: card content has no contrast, in either theme

`LaneRow.tsx` force-overrides the `--card` CSS variable to `#232329`
(near-black) for this lane only, via inline style
(`LaneRow.tsx:30-32`):

```ts
const cardOverride = lane.autonomy === 'autonomous'
  ? { '--card': '#232329' } as React.CSSProperties
  : undefined
```

This scopes `--card` to near-black regardless of theme — correct intent. But
`--card` is the *only* variable this override touches. Everything that reads
`text-foreground`, `text-muted`, `border-border-subtle`, or `bg-card-hover`
inside that lane still resolves against the **active theme's** default value
for those tokens, not against "readable-on-a-dark-card":

- `JobCard.tsx:45` — job title: `text-foreground`. In light theme,
  `--foreground: #0f172a` (near-black navy, `globals.css:22`) — near-black
  text on a near-black card. In dark theme, `--foreground: #f7f8f8` — this
  one happens to work, by accident of the theme's own default rather than by
  design.
- `JobCard.tsx:83` / `LinkedArtifact.tsx:23` — blueprint/linked-artifact
  chips: `bg-card-hover text-muted`. In light theme, `--card-hover: #f8f5ff`
  — a bright lavender chip stamped on a near-black card.
- `JobCard.tsx:41` — hover state: `hover:bg-card-hover`. Same light-theme
  flash on hover.
- `EmptyCell.tsx:5` — the placeholder dash: `text-muted/30`. Low-opacity gray
  on near-black reads as nothing in either theme.
- Card borders (`border-border-subtle`) are a black-tinted 6%-alpha in light
  mode — invisible against a black card, so cards fuse into one shape instead
  of reading as distinct rows.

**The rail column doesn't have this problem** — `LaneRail.tsx` already
handles it correctly via an explicit `ink: 'inverted'` prop
(`ink === 'inverted' ? 'text-white' : 'text-foreground'`, `LaneRail.tsx:24-25`).
That fix was applied to the rail (icon/name/description) when the lane
ramp shipped, but never propagated to the cards inside the lane. That's the
actual gap: one column of the lane got a real fix, the rest of it didn't.

### A confirming clue: a dead design token

```
--autonomy-lane-3-ink: #fafafa;   /* globals.css:139 (:root) and :258 (.dark) */
```

This token exists in both theme blocks and is never read anywhere in the
codebase (confirmed by grep). It's the same class of defect the
`autonomy-map-hardening` epic found before ("a design-token family that
resolved to nothing at runtime") — evidence that an ink token *was* planned
for this lane's content, not just its rail, and the wiring was dropped.

### Not affected

The radial Map view (`SkyView`/`FanView`/`DepartmentHub`) doesn't reference
`--autonomy-lane-*` at all — it has its own, separate autonomy-encoding
scheme. This PRP is Board-view only.

## Locked decisions

- **Scope: whole board, every department** — not Operations-specific. Fix
  the shared components once; verify Operations, one other department, and
  the unfiltered board.
- **Design direction: keep the lane dark, fix contrast** — preserve the
  "darkest lane = most autonomous" encoding from the original chart spec.
  Don't make this lane theme-adaptive like the other two; make it correctly
  legible as the deliberately-dark one, in both themes.
- **Bundle in the adjacent issues found during root-causing**: the
  `EmptyCell` dash opacity, the `hover:bg-card-hover` flash, and the
  `LinkedArtifact`/blueprint chip background — all are the identical root
  cause (theme-default tokens leaking into a lane that overrides only
  `--card`), not a separate bug, so fixing them here is a natural extension
  of the same diff rather than new scope.

## Fix design

**Extend the existing `cardOverride` pattern instead of prop-drilling.**
`LaneRow.tsx` already scopes one CSS variable (`--card`) to the autonomous
lane's `<section>` via inline style, and it already cascades correctly to
every descendant that reads `var(--card)` through Tailwind's `bg-card`
utility. The fix is to scope the *rest* of the tokens that lane's descendants
actually use, the same way:

```ts
const laneOverride = lane.autonomy === 'autonomous'
  ? {
      '--card': '#232329',
      '--card-hover': '#2a2a32',
      '--card-active': '#303038',
      '--foreground': 'var(--autonomy-lane-3-ink)',   // wires up the dead token
      '--muted': '#a1a1aa',
      '--border-subtle': 'rgba(255, 255, 255, 0.08)',
    } as React.CSSProperties
  : undefined
```

Values need real visual tuning during implementation (see "Known gaps" —
no live browser in this environment), but the *mechanism* is right: every
consumer inside the lane (`JobCard`, `LinkedArtifact`, `EmptyCell`, the
blueprint chip) already reads these tokens via Tailwind utilities
(`text-foreground`, `text-muted`, `border-border-subtle`, `bg-card-hover`) —
scoping the variables fixes all of them at once, with no changes to those
components' own JSX. `LaneRail.tsx`'s existing `ink` prop is left alone
(it already works via explicit branching, not CSS-variable cascade, and its
icon-box treatment uses `bg-background`/`border-border-default` — tokens too
broadly used elsewhere to safely re-scope at the section level).

**Fix `--autonomy-lane-3` in dark mode** so it's perceptibly distinct from
`--background` while staying the darkest of the three lanes (preserve the
manual → assisted → autonomous ordering). Needs a value between
`--autonomy-lane-2` (`#18181c`) and `--background` (`#09090b`) with enough
delta from `--background` to read as a distinct surface — e.g. in the
neighborhood of `#0f0f13`, tuned visually during implementation, not
hardcoded here without seeing it rendered.

**Light mode's `--autonomy-lane-3`** (`#18181b`) is already far enough from
light `--background` (`#f4f4f5`) — no blend-in problem there, only the
token-propagation problem above.

## Files touched (expected)

- `src/app/globals.css` — `--autonomy-lane-3` dark-mode value (bug 1).
- `src/features/autonomy/components/board/LaneRow.tsx` — expand
  `cardOverride` → `laneOverride` with the additional scoped variables
  (bug 2).
- No changes expected to `JobCard.tsx`, `LinkedArtifact.tsx`,
  `EmptyCell.tsx`, `Pips.tsx`, or `LaneRail.tsx` — they already read the
  right tokens; the fix is supplying correct values for those tokens within
  this lane, not changing what each component reads.

## Acceptance criteria

- In dark theme, the "Fully autonomous" lane reads as a **distinct section**
  — visible boundary against the page background, visible rail column,
  visible gaps between cards — not a void.
- In light theme, every job card's title, wave/stage caption, linked-artifact
  chip, blueprint chip, and empty-cell dash are legible against the dark
  card fill (contrast ratio ≥ 4.5:1 for body text, ≥ 3:1 for large text,
  matching the bar the original `autonomy-map` epic's own QA doc set for this
  exact lane).
- Hovering a job card in this lane no longer flashes an unrelated
  light-theme highlight color.
- The manual and assisted lanes are visually unchanged in both themes.
- Reproduced and fixed against: `/autonomia?dept=operations`,
  `/autonomia?dept=<some other department>`, and `/autonomia` (unfiltered).

## Verification

- `npm run typecheck`, `npm run i18n:lint`, `npm run build` — ran clean on
  `fix/autonomy-board-autonomous-lane-contrast`. No logic or string changes;
  run for house-rule compliance (same as PRP 18, the closest precedent — a
  pure CSS/token fix).
- Visual: both themes, at least two departments plus the unfiltered board,
  confirming the acceptance criteria above. **Not run** — see Known gaps.

## Known gaps

- **No live browser verification happened, before or after implementation.**
  Three separate `/browse` attempts across this PRP's lifecycle all hit the
  same wall: `/autonomia` redirects to `/login` (session-gated route), and
  cookie import from an installed browser fails with
  `DPAPI decryption failed` — the same environment limitation prior sessions
  in this repo have hit. The root cause, the fix, and the specific hex
  values shipped (`--autonomy-lane-3: #121216` in dark mode;
  `laneOverride`'s `--card`/`--card-hover`/`--card-active`/`--muted`/
  `--border-subtle` in `LaneRow.tsx`) are all derived from reading
  `globals.css`'s existing token values and Tailwind's `@theme inline`
  mapping, not from a rendered screenshot. **A human with a logged-in
  browser session should confirm this renders correctly** (both themes, at
  least Operations plus one other department, and the unfiltered board)
  before treating the acceptance criteria above as met.
- Exact contrast-ratio math (WCAG AA check against the shipped hexes) was
  not computed — reasoned qualitatively from the theme's own existing
  dark-mode `--foreground`/`--muted` values (which the fix reuses) against
  the new `#232329` card fill, not measured.
