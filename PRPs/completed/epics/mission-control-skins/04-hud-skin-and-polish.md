# PRP 04: HUD skin, default flip, cross-skin polish

> **Epic:** Mission Control Skins (`mission-control-skins`)
> **Status:** Not started.
> **Dependencies:** PRP 03 (all three trees must exist before the pass that
> compares them).
> **Branch:** `feat/mc-hud-skin-and-polish`, from `main` after PRP 03 merges.
> **Ships:** the **HUD** skin restyled from today's plain Titaniumorphism to
> the approved concept, the default flipped to `paper`, and the accessibility /
> responsive / regression pass across all three.

---

## Goal

Close the epic. Three finished skins, the right one on by default, and one
honest pass over everything the three have in common.

Approved concept:
<https://claude.ai/code/artifact/2665021c-1455-44e8-bbd3-8e10b3cc7516>

## Part 1 — the HUD skin

`skins/hud/` today is the *original* Mission Control implementation, moved
verbatim by PRP 01. It is plain Titaniumorphism (`solid-card`,
`card-interactive`, `deck-chip-btn`), not the HUD concept. Restyle it.

This is the smallest of the three visual builds, because it is the one closest
to what the app already has — and that is the skin's whole identity: **the
command-centre read, built from the app's own language.**

The concept borrows deliberately from `globals.css`'s existing `.cc-*` system
(the Live voice tab, ~lines 505–660): ambient dot-grid drift, glass bezel
panels, mono uppercase status labels, a corner seal dot, a one-time load sweep.
**That system is hardcoded dark-only** (`--cc-panel-bg: rgba(9,10,16,.58)`,
white-alpha text). Mission Control is a page people open in daylight, so this
skin **rebuilds those ideas theme-aware in `skins/hud/skin.css`** rather than
reusing the `.cc-*` classes. Do not import them and do not "fix" them —
`/chat?tab=live` depends on their dark-only behaviour.

Colour here comes from the **app's own tokens** (`--primary`, `--gold`, the
semantic trio) plus four source hues, which is what makes this the skin that
sits most naturally beside the rest of the app. Note the consequence and accept
it: this is the one skin the app palette visibly influences, because it is
built from palette-owned tokens. That does not contradict epic decision 2 —
the skin still owns its own colour *system*; that system just happens to be the
app's.

Specifics from the concept: hero with a mono eyebrow and live "synced" pulse, a
gradient title, day-summary stat chips, glass bento tiles with the anchor tile
given a soft red glow ring, source-coloured card left edges, coloured lane top
rules, and a live clock with a time-of-day greeting.

## Part 2 — flip the default

`DEFAULT_MISSION_CONTROL_SKIN` → `'paper'` (epic decision 3).

PRP 01's registry test already asserts the default is a member of the list, so
a typo fails loudly. What that test cannot catch: **every existing user with no
cookie now sees an entirely different page** (Hazard 10). That is intended, and
it is this PRP's most user-visible change — call it out in the PR body rather
than burying it in a diff line.

## Part 3 — the cross-skin pass

Everything below is **per skin**, three times. It is the bulk of the PRP.

### Accessibility

- Visible keyboard focus on every interactive element in all three trees. The
  concepts style hover heavily and focus not at all — this is a real gap in all
  three, not a nitpick.
- Tab order through header → filters → board → detail modal is sane.
- `Modal.tsx`'s focus-on-open and Esc-to-close still work under each skin's
  restyling.
- `RefreshResetControls`' `role="status"` live region survives in all three
  (Hazard 11) — the single most likely thing to have been dropped while
  rebuilding a prettier header three times.
- Colour is never the *only* carrier of meaning. Paper's source encoding needs
  a text label alongside the hue; Widgets' rings need their legend; HUD's lane
  rules need their headings.
- Contrast: check Paper's chartreuse-on-cream and Widgets' yellow-on-glass
  specifically. Both are the kind of high-chroma accent that passes by eye and
  fails a ratio check.

### Responsive

390px for all three, and the two known-fragile spots: Paper's
`grid-template-areas` bento, and the five-lane board in every skin. No
horizontal page scroll in any skin at any width.

### Motion

`prefers-reduced-motion` guards in all three stylesheets, covering grid drift,
settle-in, ring draw, load sweep, pulsing dots, and the chrome orb.

### Regression

- The other surfaces still look right — the skins must not have leaked
  (Hazard 3). Grep for any skin rule missing its `[data-mc-skin=…]` prefix.
- `data-mc-skin` is cleared from `<html>` on navigating away.
- App palette switching still works everywhere, and still does not touch
  Mission Control under `paper` or `widgets`.
- Build output: three separate skin chunks, only one loaded per request
  (Hazard 5). Worth re-checking now that all three exist — this is the first
  point where getting it wrong is actually expensive.

## Part 4 — docs

- `docs/` gets a short Mission Control skins section, or a new file, covering
  the three skins, the cookie, and the two pickers. Follow whichever pattern
  `docs/CAPABILITIES.md` and `docs/COMMAND-DECK.md` already use.
- The epic README's status block: what shipped, and — honestly — that no
  browser click-through happened here.
- Move `PRPs/epics/mission-control-skins/` → `PRPs/completed/epics/`.

## Acceptance

1. All three skins are reachable, complete, and switchable from both pickers.
2. A fresh browser (no cookie) gets **Paper**.
3. Each skin passes its own reduced-motion, focus, 390px, and contrast checks.
4. The live-region announcements work in all three.
5. No skin's CSS is reachable from any other page.
6. Typecheck / test / i18n:lint / build green; the three shared-core suites
   pass **unchanged**, which after four PRPs is the real proof decision 1's
   boundary held.

## Verification note — read this before claiming the epic is done

This epic is **entirely visual**, and this environment has no browser. Three
skins × two themes × two locales × desktop and 390px is twelve renderings
nobody in this session will have looked at.

Everything above is verified by reading code, compiled CSS, and build output.
The PR must say so plainly, and the owner should do a real click-through before
trusting the result — that is not a formality here, it is the only step that
can actually confirm the epic's whole premise.
