# PRP 03: Widgets skin

> **Epic:** Mission Control Skins (`mission-control-skins`)
> **Status:** Not started.
> **Dependencies:** PRP 02 (the pickers must exist for this skin to be
> reachable; the shared-core contract is proven by then).
> **Branch:** `feat/mc-widgets-skin`, from `main` after PRP 02 merges.
> **Ships:** the **Widgets** skin — Apple Health / Widgets-gallery content
> rendered with a futuristic form. Includes the epic's only new data
> derivation.

---

## Goal

The skin the owner arrived at by synthesis: *"me gustan más los widgets de la
opción 2 y la forma futurista de la 1."* Apple's widget vocabulary — activity
rings, app-icon badges, a segmented control, Reminders-style rows — rendered
with an ambient dot-grid backdrop, glass panels that glow in their own accent,
and mono readouts. It should read like visionOS: Apple's material, lit from
within.

Approved concept:
<https://claude.ai/code/artifact/2a58a4a7-6a83-482c-831d-ad9213220253>

## The design, as decided

- **Apple HIG system colours**, with real light and dark variants (`#007AFF` →
  `#0A84FF`, and so on). Each source maps to the Apple app it resembles: Slack →
  Messages green, Gmail → Mail blue, Calendar → the red icon with **the live
  day number**, Manual → Reminders orange.
- **Every glass panel carries its own accent** in its border, glow, and count
  badge — the futuristic half of the synthesis. A panel is not neutral-bordered.
- **Semantic status keeps its own colours here**, unlike Paper. Apple's own
  system does exactly this (red/orange/green mean things), so the source
  badge is a small dot while the lane owns the status hue. Stating it because
  it is a *deliberate divergence* from PRP 02's colour rule, not an
  inconsistency: the two skins encode information differently on purpose.
- **Type is the system stack.** SF Pro is not embeddable outside Apple
  platforms; `-apple-system` degrades honestly to the OS font rather than
  faking it with a webfont. The repo's Inter is the fallback on non-Apple
  systems and that is the correct outcome.

## Hazard 7, in full — the rings

The concept's ring percentages ("Urgent handled 65% / Replies sent 80% /
Meetings done 45%") were **invented for the mockup**. This is the only place in
the epic where a skin needs data that does not already exist.

Define the derivation in **`lib/momentum.ts`** — shared and unit-tested, not
inline in the component (Hazard 1), even though only one skin consumes it today.

Three rings, each a completed/total ratio over the store's current tasks:

| Ring | Numerator | Denominator |
|---|---|---|
| Urgent handled | `urgent` tasks now `done` | all tasks that are or were `urgent` |
| Replies sent | `slack`/`gmail`-sourced tasks now `done` | all `slack`/`gmail`-sourced tasks |
| Meetings done | `calendar`-sourced tasks now `done` | all `calendar`-sourced tasks |

**The first row hides a real modelling problem.** `MissionTask` has no history
— a task moved from `urgent` to `done` no longer reports `urgent`, so
"urgent tasks now done" is unknowable from current state alone. Two honest
options; **pick one and write the reasoning into the file**:

- **(a)** Derive the denominator from the *fixture seed* (`fixtureTasksAsMissionTasks()`),
  which is immutable and does know which tasks started urgent. User-created
  tasks are then excluded from this ring. Simple, needs no schema change, and
  the ring measures "the day as it arrived" — arguably the right question.
- **(b)** Add an `initialStatus` field to `MissionTask`, set at seed and at
  `buildUserTask`. More correct, but it touches the shared type, the store, the
  merge logic, and `merge.test.ts` — which PRP 01's acceptance says should not
  need editing. **If (b) is chosen, that is a real cost to state in the PR, not
  to hide.**

Recommendation: **(a)**, and say so in the ring's own label if it changes what
the number means.

**Zero denominators must degrade honestly** — an empty ring and a dash, never
`NaN%` and never a full ring. Cover it in `momentum.test.ts` explicitly; a
filter that excludes every calendar task makes this reachable in one click.

## Detailed changes

### 1. `skins/widgets/skin.css`

Same contract as PRP 02: feature-local, every rule
`[data-mc-skin='widgets'] .mc-…`, dark keyed on the app's `.dark` class rather
than the artifact's `prefers-color-scheme` media query.

Recipes: the vibrancy panel (`backdrop-filter` + accent-tinted border and
glow), the app-icon tile (gradient fill, inner highlight, coloured halo), the
segmented control, and the Reminders-style row.

### 2. `skins/widgets/` component tree

Nine components plus **`MomentumRings.tsx`** — an SVG of three concentric
`stroke-dasharray` rings with a staggered draw animation and per-ring
`drop-shadow` glow. It reads `lib/momentum.ts`; it computes nothing itself.

The rings are decorative *and* informational, so the widget needs a text
equivalent for screen readers — the legend already states each value in words,
so mark the SVG `aria-hidden` and let the legend carry it. Do not leave the SVG
unlabelled and un-hidden.

Calendar's icon tile renders the **live day number**, from the same clock the
header uses.

### 3. i18n

Ring labels are new UI copy and must be genuinely bilingual:
`missionControl.momentum.title` / `.urgentHandled` / `.repliesSent` /
`.meetingsDone`, plus an empty-denominator string. Everything else reuses the
existing `missionControl.*` keys (Hazard 8).

## Acceptance

1. `business-os-mc-skin=widgets` renders this skin; the other two are
   unaffected.
2. Rings show values derived from real store state, and visibly change after
   marking a task done.
3. A zero denominator renders the degraded state, not `NaN%`.
4. `momentum.test.ts` covers all three rings, the zero case, and the
   all-complete case.
5. The Calendar icon shows today's real day number.
6. Live-region announcements and the Reset confirm survive (Hazard 11).
7. Modals render as Widgets, not Titaniumorphism (Hazard 3).
8. Light/dark via the app's own toggle; `prefers-reduced-motion` stops the ring
   draw, grid drift, and pulses.
9. 390px: widgets stack to one column, rings widget stays legible, board
   collapses. No horizontal scroll.
10. Typecheck / test / i18n:lint / build green; `merge.test.ts`,
    `selectors.test.ts`, `board-handoff.test.ts` pass **unchanged** — or, if
    option (b) was taken above, the PR states exactly why `merge.test.ts` had
    to change and what that bought.

## Out of scope

- Restyling `hud` (PRP 04) or touching `paper`.
- Flipping the default (PRP 04).
- Adding rings to the other two skins.
