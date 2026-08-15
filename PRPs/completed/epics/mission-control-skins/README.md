# EPIC: Mission Control Skins (`mission-control-skins`)

> **Status: done.** Scoped and shipped 2026-08-15, all 4 PRPs, each
> independently merged to `main` (PRs #120–#123). Follows the
> `mission-control` epic, which shipped the page itself and the app-wide
> palette axis.
>
> All three skins are live and switchable; the default is `paper`. The three
> shared-core suites (`merge.test.ts`, `selectors.test.ts`,
> `board-handoff.test.ts`) pass **unchanged** through all four PRPs — the
> boundary hazard 1 named held. `momentum.test.ts` (PRP 03, 6 tests) is new,
> covering the epic's one real data derivation.
>
> **A finding beyond the epic's own written scope, caught during PRP 04's
> accessibility pass:** the two colors this README had flagged for a
> contrast check ("Paper's chartreuse-on-cream and Widgets' yellow-on-glass")
> turned out to be an undercount — computing WCAG relative luminance by hand
> for every accent-colored *text* usage (not border/background/dot/icon
> usages, which are held to a looser 3:1 non-text threshold) found **real,
> quantified failures** in small colored text across all three skins: Paper's
> `.mc-task-src`/`.mc-task-wait`/`.mc-warn-text` (chartreuse ~1.7:1, butter
> ~1.3:1, coral ~3.1:1 — all under the 4.5:1 minimum), Widgets'
> `.mc-lane-title`/`.mc-w-count`/`.mc-eyebrow`/`.mc-warn` (Apple's own system
> blue/orange measure ~3.6:1/~2:1 as small text, calibrated for icon fills
> and large text, not this), and HUD's `.mc-lane-head h4`/`.mc-count-badge`/
> `.mc-src-pill`/`.mc-warn-line` (the app's own `--warning` amber measures
> ~1.9:1 here). Fixed by a consistent rule applied everywhere: an accent
> color that fails as small text moves to the skin's neutral ink/foreground,
> keeping the color signal on the border/dot/edge/background tint that
> already carried it — and for the few spots that are genuinely about
> severity (warning/error copy), a properly-darkened, WCAG-checked "ink"
> variant of that same hue (`--mc-error-ink`, `--mc-warning-ink`,
> `--mc-orange-ink`, `--mc-blue-ink`), never the app's own semantic
> `--warning`/`--error` tokens touched directly. **One genuine edge case
> left as a documented, out-of-scope finding rather than "fixed":** HUD's
> `.mc-eyebrow` deliberately reads the app's own `--primary` token (the
> whole point of that skin per its own design), and the `chartreuse` app
> palette's `--primary` (#5f8a00) measures ~3.7:1 as small text — below
> 4.5:1. Reworking the `chartreuse` palette's own primary color is an
> app-wide change well outside this epic's remit (it would affect every
> `text-primary` usage across the app under that palette, not just Mission
> Control), so it's recorded here rather than silently patched around.
>
> **What a live session could not verify** — the standing gap every UI epic
> in this repo has recorded, unchanged by this one: the full browser
> click-through. Three skins × two themes × two locales × desktop and 390px
> is twelve renderings nobody in this session looked at; the contrast fixes
> above were verified by computing WCAG luminance ratios by hand against the
> literal color values in each `skin.css`, not by looking at rendered
> pixels. The owner should do a real pass before trusting this fully,
> exactly as PRP 04 itself says.

## Goal

Let the owner pick **one of three complete visual designs** for
`/mission-control` — the same way they already pick a palette — and have that
choice persist, apply on first paint, and be switchable both from Settings and
from the page itself.

The three designs are not colour variations. Each is a distinct visual system
with its own materials, layout, and information design, approved from working
HTML concepts:

| Skin id | Name | The idea |
|---|---|---|
| `paper` | Paper | The moodboard read literally: translucent **acrylic slabs with a visible coloured edge** laid on warm cream paper with real grain, halftone dot screens, checkerboard weave, inflated pillow icons, an irregular `grid-template-areas` bento. |
| `widgets` | Widgets | Apple Health / Widgets-gallery content — **activity rings**, app-icon badges, a segmented control, Reminders-style list rows — rendered with a futuristic form: ambient dot-grid backdrop, glass panels with a colour-tinted glow edge, mono readouts. |
| `hud` | HUD | The pure command-centre read: ambient grid + radial glow, glass bento tiles, source-coloured card edges, coloured lane rules, mono status labels, a live clock and a load sweep. Closest to the app's existing `.cc-*` Live-voice language. |

## Approved concepts

Working HTML, published as artifacts. These are **art direction, not code to
port** — see Hazard 6.

- Paper — <https://claude.ai/code/artifact/2c9f5b9f-bf11-4c4b-a632-5e51fbcb6bd0>
- Widgets — <https://claude.ai/code/artifact/2a58a4a7-6a83-482c-831d-ad9213220253>
- HUD — <https://claude.ai/code/artifact/2665021c-1455-44e8-bbd3-8e10b3cc7516>

Source files for all three live in this session's scratchpad and are **not**
committed; the artifacts above are the durable reference.

## Scope

1. [01-skin-infrastructure.md](01-skin-infrastructure.md) — the skin axis:
   id type + registry, cookie persistence, the **server-side** resolver in
   `page.tsx`, per-skin dynamic imports, and relocating today's components into
   `skins/hud/` as a pure move. The page renders identically to today; nothing
   user-visible changes. Proves the seam before any pixels move.
2. [02-paper-skin.md](02-paper-skin.md) — the Paper skin, plus the Settings
   picker and the on-page switcher (meaningful once a second choice exists).
   Default stays `hud` through this PRP.
3. [03-widgets-skin.md](03-widgets-skin.md) — the Widgets skin, including the
   activity-rings summary — the one genuinely new data derivation in this epic
   (see Hazard 7).
4. [04-hud-skin-and-polish.md](04-hud-skin-and-polish.md) — restyle `hud` from
   today's plain Titaniumorphism to the approved HUD concept, flip the default
   to `paper`, and run the cross-skin accessibility / 390px / reduced-motion /
   regression pass.

## Fixed decisions

Confirmed with the owner 2026-08-15, four questions:

1. **Three separate component trees**, not shared components with per-skin CSS
   and not colour-token-only skins. Chosen deliberately for full fidelity to
   each concept, accepting ~3× the presentation code. **This decision has a
   hard boundary, and the boundary is the point of Hazard 1:** only
   *presentation* triples. `data/`, `types/`, `stores/`, `lib/` and `hooks/`
   stay singular and shared, and their existing tests are the proof.
2. **The skin owns its colours inside Mission Control.** Each skin brings its
   full colour system (Paper = the moodboard palette, Widgets = Apple system
   colours, HUD = the app's own tokens). The app-wide palette picker
   (`tissue`/`acrylic`/`chartreuse`) keeps governing every other page and does
   **not** tint Mission Control. This is how all three concepts were designed;
   letting the palette tint them would erase what distinguishes two of the
   three.
3. **`paper` is the default** on a fresh install — it is the only one of the
   three that answers the original brief's art direction, and the most
   distinctive. Flipping the default is deliberately the *last* step (PRP 04),
   so every earlier PR leaves the page looking like it does today.
4. **Both entry points:** a section in Settings alongside Theme and Palette,
   **and** a switcher in Mission Control's own header for trying skins on. The
   on-page switcher is per-skin presentation (each header differs), so it is
   built three times — accepted under decision 1.

## Known hazards, named up front

1. **Three trees will drift into three copies of the business logic unless the
   shared core is enforced.** Today `merge.ts` (Refresh/Reset semantics),
   `selectors.ts` (the five glance regions), `board-handoff.ts` (the status
   mapping) and `resolve-source.ts` are pure and already sit outside
   `components/`. Every skin must import them, never reimplement them. The
   existing suites — `merge.test.ts` (12 tests), `selectors.test.ts`,
   `board-handoff.test.ts` (9 tests) — must keep passing **unchanged** through
   all four PRPs. If a PRP needs to edit them, that is the signal something
   presentational leaked into the core.

2. **A component-tree skin is a *rendering* decision, and localStorage cannot
   make one without a hydration mismatch.** The palette axis gets away with
   localStorage because it only flips CSS custom properties. Here the skin
   decides *which React tree renders* — the server would render the default
   tree, the client would swap to a different one, and React would throw a
   hydration error (or blank-flash if gated on a `hasHydrated` flag the way the
   task store already is). **Therefore the skin persists in a cookie**
   (`business-os-mc-skin`), read server-side via `cookies()` in
   `src/app/(main)/mission-control/page.tsx`, which is already a server
   component. Correct tree on first paint, no mismatch, no flash, no blocking
   script. This is a deliberate divergence from the palette's mechanism, driven
   by the difference in what is being switched — not an inconsistency to
   "fix". Changing skin client-side writes the cookie and calls
   `router.refresh()`.

3. **Skin CSS must not leak to the rest of the app, and must reach portalled
   modals.** These pull in opposite directions. `Modal.tsx` portals to
   `document.body`, so a selector scoped to a Mission Control subtree will
   never reach the task-detail, new-task, or reset-confirm dialogs — under the
   Paper skin they would render as Titaniumorphism cards inside an acrylic-and-
   paper page. Contract: the skin attribute goes on `<html>`
   (`[data-mc-skin]`), and **every** skin rule is written as
   `[data-mc-skin='x'] .mc-…`, where the `.mc-` prefix confines it to Mission
   Control's own elements including its portalled ones. Greppable, and neither
   half of the tension is left to chance.

4. **`globals.css` is already ~2,200 lines.** Three complete visual systems do
   not belong in it. Precedent exists for a feature-local plain stylesheet:
   `src/features/chat/components/hljs-override.css`. Each skin ships
   `skins/<id>/skin.css`, imported by that skin's own tree — which also means
   an unselected skin's CSS never loads.

5. **Bundle size triples unless each skin is dynamically imported.** With the
   server resolving the skin from the cookie, `page.tsx` should
   `next/dynamic`-import only the chosen tree, so the other two ship neither
   JS nor CSS. Getting this wrong is invisible in dev and costly in
   production.

6. **The concepts are mockups, with fabricated content hardcoded into them.**
   They contain invented greetings, made-up project names ("Guide Glossary",
   "Finances"), and hand-written counts. Every one of those must come from the
   real selectors, the real store, and the real `useTasks()`/`useProjects()`
   hooks. Port the *design*; derive the *data*. Nothing in a mockup's markup
   should be copied verbatim into a component.

7. **The Widgets skin's activity rings are the only new data derivation in the
   epic, and the concept faked their numbers.** "Urgent handled 65% / Replies
   sent 80% / Meetings done 45%" were invented for the mockup. Real percentages
   need real denominators from the fixture set, and PRP 03 must define them
   explicitly in `lib/` (shared, tested — Hazard 1), not inline in the
   component. If a denominator is zero the ring must degrade honestly rather
   than render `NaN%` or a full ring.

8. **All three skins render the same content, so the i18n namespace must not
   triple.** Every skin reuses `missionControl.*`. New keys are only for the
   skin names and the switcher (`settings.missionControlSkin.*`). Note that
   `settings.palette.*` shipped deliberately untranslated (identical EN text in
   ES), matching several pre-existing `settings.*` namespaces — the skin names
   are proper nouns and should follow the same pattern, but the switcher's
   labels and `aria-label`s are real UI copy and must be genuinely bilingual.
   `npm run i18n:lint` scans all three trees.

9. **Three designs means three reduced-motion, focus, and 390px passes.** Each
   concept animates (grid drift, ring draw, settle-in, load sweep, pulsing
   dots). Each needs its own `prefers-reduced-motion` guard, visible keyboard
   focus on every interactive element, and a real 390px layout — the Paper
   skin's `grid-template-areas` bento and the board's five lanes are the two
   places most likely to break. This is per-skin work, not one shared pass.

10. **Existing Mission Control users get a visible change when the default
    flips to `paper` (PRP 04).** Anyone who has been using the page sees an
    entirely different design with no stored preference. Acceptable — the page
    is days old and the skin is switchable — but it is a real behaviour change
    and belongs in PRP 04's own verification, not a footnote.

11. **`RefreshResetControls` announces via `role="status"`, and each skin
    rebuilds that header.** The live-region announcements for Refresh
    ("N added" / "none added") and Reset are accessibility behaviour, not
    decoration. Each skin's header must keep them; a skin that renders prettier
    buttons and drops the live region is a regression that nothing in CI would
    catch.

## Deliberately out of scope

- **Skinning any other page.** This axis governs `/mission-control` only.
  The app-wide palette (decision 2) keeps owning everything else.
- **Per-user server-side skin storage.** The cookie is per-browser, matching
  how theme and palette already behave. No Supabase column, no `/api` route.
- **Making the skin agent-operable.** No `create_skin`-style action, no entry
  in `AGENTS.md`'s operator table — this is a human appearance preference, the
  same as Theme and Palette, neither of which the agent sets either.
- **Changing the page's data, routes, permissions, or the `/api/tasks`
  handoff.** Every PRP here is presentation over an unchanged core (Hazard 1).
- **A fourth skin, or user-authored skins.** Three, code-owned.
- **Reconciling the cookie-vs-localStorage split** between this axis and
  theme/palette (Hazard 2). The split is intentional and documented.

## Verification standard for every PRP

`npm run typecheck`, `npm run test`, `npm run i18n:lint`, `npm run build` — all
four green before any PR. Plus, for this epic specifically: the three shared-core
suites pass **unchanged** (Hazard 1).

**What no PRP here can verify in this environment:** the browser click-through.
No browser is available (the standing gap every UI epic in this repo has
recorded), and this epic is *entirely* visual — three designs × two themes ×
two locales × desktop and 390px. Every PRP must state plainly that its visual
result was verified by reading code and compiled CSS, not by looking at it, and
the owner should expect to do a real pass at the end of PRP 04.
