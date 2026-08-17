# PRP 02: Paper skin + the pickers

> **Epic:** Mission Control Skins (`mission-control-skins`)
> **Status:** Not started.
> **Dependencies:** PRP 01 (the skin seam must exist).
> **Branch:** `feat/mc-paper-skin`, from `main` after PRP 01 merges.
> **Ships:** the **Paper** skin — the moodboard read literally — plus the
> Settings section and the on-page switcher, which become meaningful now that
> there are two real choices. Default stays `hud`.

---

## Goal

Build the first genuinely new visual system, and the two ways to reach it.

Paper is the epic's most distinctive skin and the one that answers the original
brief's art direction: **acrylic slabs with a visible coloured edge, laid on
warm cream paper**, alongside halftone screens, checkerboard weave, soft pillow
forms, and an irregular bento.

Approved concept:
<https://claude.ai/code/artifact/2c9f5b9f-bf11-4c4b-a632-5e51fbcb6bd0>

## The design, as decided

Two calls made while designing this skin, both deliberate and both worth
preserving because they are the reason it reads as material rather than as a
recoloured dashboard:

1. **Colour encodes source, not status.** The moodboard treats every hue as an
   object identity, never as a scale. Encoding both axes with these hues
   collides immediately (coral = Gmail *and* urgent?). So the four sources own
   the four hues — Slack violet, Gmail coral, Calendar cobalt, Manual
   chartreuse — and lane status is carried by **form**: edge weight, label, and
   a pressed-into-the-paper treatment with a struck-through title for Done.
   Only `urgent` gets a hue of its own (magenta), which no source uses.
   Consequence worth stating plainly: **Done is not green here, and that is not
   an oversight.**
2. **Dark mode is a translation, not an inversion.** Coloured acrylic on a dark
   surface reads as lit from within, so slabs gain saturation and edge glow
   rather than flipping to grey. The paper grain stays, switching from
   `multiply` to `screen`.

## Ground truth to re-verify before building

- The concept's markup contains **fabricated content** — an invented greeting,
  made-up project names, hand-written counts (Hazard 6). Every value comes from
  `lib/selectors.ts`, the store, and `useTasks()`/`useProjects()`.
- The five glance regions and their empty states already exist in
  `selectors.ts` and the `missionControl.empty.*` keys. The concept shows no
  empty states at all — build them.
- `RefreshResetControls` carries a `role="status"` live region and a Reset
  confirmation modal (Hazard 11). Both survive into this skin's header.
- `TaskDetailPanel` / `NewTaskForm` / the Reset confirm all render through
  `Modal.tsx`, which portals to `document.body` (Hazard 3).

## Detailed changes

### 1. `skins/paper/skin.css`

Feature-local stylesheet, imported by the skin's own tree (Hazard 4), so it
never loads for another skin. **Every rule** is written
`[data-mc-skin='paper'] .mc-…` (Hazard 3) — which is also what lets it reach
the portalled modals.

Token block at the top, namespaced `--mc-*` so nothing can leak into or read
from the app palette (epic decision 2): the moodboard palette
(coral / cobalt / violet / lilac / chartreuse / magenta / butter / blush),
warm paper ground, violet-biased ink, and the `--edge` / `--src` locals the
slab and chip recipes take.

The load-bearing recipes:

- **`.mc-slab`** — the acrylic block. Stacked hard-edged box-shadows
  (`0 5px 0 -1px`, `0 9px 0 -2px`) give it thickness; a tinted face gradient
  plus an inner bottom bounce make it read translucent rather than painted.
- **`.mc-pillow`** — the inflated icon form (asymmetric border-radius, inner
  highlight + inner shade).
- **`.mc-halftone`** — a real dot screen via `radial-gradient` + `mask-image`.
- **`.mc-chip-row` / `.mc-task`** — paper chips with a source-hue bookmark tab.
- **`.mc-lane-done`** — the pressed-in treatment (inset shadow, no hover lift).

Theme handling follows the repo's own convention, not the artifact's: the app
resolves theme to a `.dark` class on `<html>`, so this stylesheet keys dark on
`.dark [data-mc-skin='paper'] .mc-…` rather than a `prefers-color-scheme`
media query. **The artifact uses the media-query form and copying it verbatim
would silently ignore the app's own light/dark toggle.**

### 2. `skins/paper/` component tree

Nine components mirroring PRP 01's `hud/` set, each importing the shared core.
The structural specifics of this skin:

- **Masthead** — mono kicker with a CSS chrome orb, large display headline,
  live clock. The headline states the actual urgent count from
  `topPriorities()`, not the mockup's literal "three".
- **`SummaryRail`** — the five counts as stacked acrylic chips. Counts come
  from the same selectors that feed the bento, so a chip can never disagree
  with the tile below it.
- **`DayAtAGlance`** — irregular `grid-template-areas` bento (`prio` 4×2,
  `sched` 2×2, the rest 2×1), collapsing to 2 columns then 1.
- **`TaskBoard`** — five lanes as thin slabs, per the colour/form decision.
- **Filters** — pressable acrylic chips that visually depress when active.
- **Header switcher** — this skin's rendering of the skin picker.

Everything reads from `useSourceFilter`, the store, and the shared selectors.

### 3. Settings section

A new `<section className="solid-card overflow-hidden p-5">` in the `general`
tab of `src/app/(main)/settings/page.tsx`, directly after the existing Palette
section, holding a new `MissionControlSkinToggle` component modelled on
`PaletteToggle.tsx`.

Two things to carry over from `PaletteToggle`, both for the same reason it
needed them: swatch colours are **hardcoded** (a skin that is not the active
`[data-mc-skin]` has no resolvable CSS vars to preview from), and the buttons
carry `aria-pressed`.

One thing that differs: `PaletteToggle` reads `useTheme()`. This picker reads
`useMissionControlSkin()`, whose `skin` is prop-threaded from the server on
`/mission-control` — but Settings is a different route with no such prop. Give
the hook a cookie-reading fallback for consumers outside the page, and note in
its doc comment which path each consumer takes. **This is the most likely bug
in the PRP:** a picker that renders the right swatches but always highlights
the default.

### 4. i18n

New keys only (Hazard 8) — `settings.missionControlSkin.title` / `.subtitle` /
`.paper` / `.widgets` / `.hud`, and the switcher's `aria-label`. Skin names are
proper nouns and follow `settings.palette.*`'s established untranslated
pattern; the title, subtitle, and `aria-label`s are real UI copy and are
genuinely bilingual. Register `widgets` and `hud` names now even though `hud`
is still unstyled and `widgets` does not exist — the picker lists all three
from PRP 01's registry.

## Acceptance

1. With `business-os-mc-skin=paper`, the page renders the Paper skin; with no
   cookie it still renders `hud` unchanged.
2. Switching from Settings **and** from the on-page switcher both persist and
   survive a reload.
3. Every one of the five glance regions renders its real data, and its empty
   state when the selector returns nothing.
4. The Refresh live-region announcements and the Reset confirmation both work
   in this skin (Hazard 11).
5. The three modals render *as Paper*, not as Titaniumorphism cards — the
   portal case (Hazard 3).
6. Light and dark both resolve through the app's `.dark` class, driven by the
   existing theme toggle.
7. `prefers-reduced-motion` disables settle-in, halftone drift, and the orb.
8. 390px: the bento collapses to one column, the board to one column, the
   masthead stacks. No horizontal page scroll.
9. Changing the app palette in Settings does **not** alter Mission Control
   under this skin (epic decision 2).
10. Typecheck / test / i18n:lint / build green; the three shared-core suites
    pass **unchanged**.

## Out of scope

- The `widgets` and `hud` skins.
- Flipping the default (PRP 04).
- Any change to selectors, merge, board-handoff, the store, or the API.
