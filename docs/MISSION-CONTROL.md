# Mission Control

**The whole idea in three lines:**

1. `/mission-control` answers "what do I need to deal with today?" in one
   screen — top priorities, messages awaiting a reply, today's schedule,
   what's blocked on someone else, what's due — over fictional, deterministic
   fixture data, alongside a separate section of real in-progress board tasks.
   The fictional fixture data only renders while **demo mode**
   (`Settings → Demo mode`, see `docs/DEMO-MODE.md`) is on — off by default,
   the page's first load shows only real board tasks.
2. It's the same feature rendered three completely different ways. Pick a
   **skin** — Paper, Widgets, or HUD — and every screen underneath (bento,
   task board, filters, both modals) redraws in that skin's own materials.
3. The data, the store, and the business logic (Refresh/Reset semantics, the
   five glance selectors, the board-handoff status mapping) are identical
   across all three. Only presentation differs.

Owner/admin only (`src/lib/permissions.ts`), pinned at the top of the sidebar
next to Chat.

## Skins

| Skin id | What it looks like |
|---|---|
| `paper` **(default)** | The moodboard read literally — acrylic slabs with a visible colored edge on warm cream paper, halftone screens, checkerboard weave, soft pillow icon forms, an irregular bento. Color encodes *source*, never status — Done reads as pressed into the paper with a struck-through title, not green. |
| `widgets` | Apple Health/Widgets-gallery content (activity rings, app-icon badges, a segmented filter control, Reminders-style rows) rendered with a futuristic form — ambient dot-grid backdrop, glass panels that glow in their own accent, mono readouts. Keeps semantic status color on the task board, unlike Paper. |
| `hud` | The pure command-centre read, built from the app's own tokens (`--primary-rgb`, `--gold-rgb`) — the one skin the active app-wide palette visibly influences. Closest to the existing `.cc-*` Live-voice-tab language, rebuilt theme-aware since that system is hardcoded dark-only. |

Switch it from **Settings → Mission Control style**, or from the switcher in
Mission Control's own header — both write the same cookie
(`business-os-mc-skin`) and take effect immediately.

## Why a cookie, not localStorage

Theme and palette (`theme-context.tsx`) live in `localStorage` because they
only ever flip CSS custom properties — the server renders one DOM, the
client's first paint can safely differ before a blocking script corrects it.
A skin is a different kind of choice: it decides **which React component
tree renders**. If that lived in `localStorage`, the server would render the
default tree and the client would swap to a different one — a hydration
mismatch, or a blank flash if gated behind a hydration flag.

So the skin persists in a cookie, read server-side in
`src/app/(main)/mission-control/page.tsx` (a server component) via
`cookies()`. The right tree renders on first paint, every time, with no
mismatch and no blocking script. `useMissionControlSkin()` has two call
sites: on the page itself it trusts the server-resolved value outright;
everywhere else (Settings) it starts at the default and self-corrects from
`document.cookie` in a mount effect — the same read-after-mount pattern
`ThemeProvider` already uses for theme and palette.

## How a skin is built

```
src/features/mission-control/
  data/            fixture JSON (slack/gmail/calendar/tasks) — shared, one copy
  types/           MissionTask, FixtureTask, etc. — shared
  stores/          the persisted zustand store — shared
  lib/             selectors, merge (Refresh/Reset), board-handoff,
                   resolve-source, momentum — shared, unit-tested, never
                   duplicated per skin
  hooks/           useSourceFilter, useSendToBoard, useMissionControlSkin
  skins/
    registry.ts    skin ids, the cookie name, the default, resolution helpers
    SkinAttribute.tsx   stamps data-mc-skin on <html> for the page's lifetime
    hud/            9 components + skin.css + colors.ts
    paper/          9 components + skin.css + colors.ts
    widgets/        9 components + skin.css + colors.ts + MomentumRings.tsx
```

Only `skins/` triples. Everything under `data/`, `types/`, `stores/`,
`lib/`, and `hooks/` is written once and imported by all three trees — if a
change ever touches one of those shared files to make a skin work, that is
itself a signal something presentational leaked into the core.

Each skin's `skin.css` is a plain, feature-local stylesheet (the one
existing precedent: `src/features/chat/components/hljs-override.css`),
imported only by that skin's own tree — an unselected skin never ships its
CSS *or* its JS, since `page.tsx` resolves the cookie and `next/dynamic`
imports only the matching tree.

**Every rule in every `skin.css` is written `[data-mc-skin='x'] .mc-…`.**
`data-mc-skin` lives on `<html>`, not on a subtree, specifically so a skin's
CSS reaches `Modal`'s portalled dialogs (task detail, new task, the reset
confirmation — all rendered on `document.body`, outside any skin's own DOM)
without ever leaking onto any other page. `Modal.tsx` carries two purely
additive props, `backdropClassName`/`panelClassName`, for exactly this:
every other caller (cron/agent edit flows) is unaffected by their default of
`''`.

## Custom Day-at-a-Glance layout (`mc-custom-layout` epic)

The five Day-at-a-Glance tiles — Top priorities, Needs a response, Today's
schedule, Waiting on, Deadlines (plus Widgets' own sixth tile, the momentum
rings) — are freely drag-resizable and repositionable, per skin, in all
three skins. This is the ONE piece of Mission Control that isn't purely
presentational per-skin CSS: it's real interactive state, backed by
`react-grid-layout`.

**Scope**: only the Day-at-a-Glance grid. The Task board and the real
in-progress board-tasks list are unrelated layouts (Kanban / a plain list)
where "resize and reposition" doesn't map onto a sensible interaction, and
were never part of this epic.

**Demo-mode boundary**: these tiles only render while demo mode is on (see
above and `docs/DEMO-MODE.md`) — this feature customizes the ARRANGEMENT of
demo content, same as every other Day-at-a-Glance interaction. It has
nothing to say about the page with demo off.

**Persistence**: `localStorage`, one key per skin —
`business-os-mc-layout:<skin>` (`src/features/mission-control/layout/
store.ts`) — deliberately its own namespace, separate from the `mc-skin`
cookie above and from demo-mode's own `business-os-demo:*` keys. A layout
preference is real user data, not demo content and not the skin axis, and
persists across a demo-mode toggle or a browser reload the same way any
other `localStorage` preference would. There is no server-side copy and no
per-installation sync — it's purely a per-browser preference, like theme.

**Architecture**:

```
src/features/mission-control/layout/
  store.ts       GlanceLayout persistence (read/write/reset/reconcile) +
                 moveWidgetInLayout/resizeWidgetInLayout — the keyboard
                 fallback's pure layout math, unit-tested here since
                 GlanceGrid.tsx itself has no component test harness
  GlanceGrid.tsx <GlanceGrid> (the react-grid-layout wrapper) and
                 <GlanceWidgetControls> (the accessible move/resize UI),
                 both dynamically imported (`next/dynamic(..., {ssr:false})`)
                 from every skin's DayAtAGlance.tsx — react-grid-layout
                 measures its container via ResizeObserver, which doesn't
                 exist server-side, and this keeps the whole dependency out
                 of every OTHER route's bundle
```

Each skin's own `DayAtAGlance.tsx` owns a `<SKIN>_DEFAULT_LAYOUT` constant
(the arrangement a first-ever visitor sees, reproducing that skin's
pre-epic bento exactly) and passes its own `cols`/`breakpoints` to
`<GlanceGrid>` only when they differ from the defaults (Widgets' own
980px/480px, 4/2/1 columns) — Paper needed both (1000px/560px, 6/2/1
columns), HUD needed neither.

**Accessibility**: react-grid-layout's drag/resize is mouse/touch-pointer
only — confirmed by reading `react-draggable`'s and `react-resizable`'s own
source, neither wires a single keydown handler or ARIA attribute anywhere.
Every tile also renders `<GlanceWidgetControls>`, a small button cluster
(move up/down/left/right, grow, shrink) revealed on hover OR `:focus-within`
(so Tab reaches it, not just a mouse hover), calling the exact same
collision-resolving primitives (`moveElement`, `verticalCompactor`) react-
grid-layout's own mouse drag uses internally — a keyboard nudge settles
exactly where an equivalent drag would, not a simplified approximation.

**Reset**: a small "Reset layout" button appears in the corner of the grid
once a layout has actually been customized (`GlanceGrid` tracks this via
`readPersistedLayout` on mount) — calls `resetPersistedLayout(skin)` and
restores that skin's own default arrangement.

**Adding a new glance widget id** (e.g. a 7th tile): add the id to
`GlanceWidgetId` in `store.ts`, add a matching entry to all three skins'
`<SKIN>_DEFAULT_LAYOUT` constants (all three breakpoints each) and to the
`widgets` array each `DayAtAGlance.tsx` builds. A persisted layout that
predates the new id is NOT broken — `reconcileLayout` appends any default
id a stored layout doesn't yet know about, letting the vertical compactor
settle its position, rather than throwing or silently dropping the tile.

## Adding a fourth skin (hypothetically)

1. Register the id in `skins/registry.ts`'s `MissionControlSkinId` union and
   `MISSION_CONTROL_SKINS` array.
2. Build `skins/<id>/` — 9 components, `skin.css` (scoped as above),
   `colors.ts`, `index.ts` exporting `MissionControlShell`.
3. Add a `next/dynamic` entry and a `SKIN_SHELLS` map entry in `page.tsx`.
4. Add the skin's name to `settings.missionControlSkin.*` in both locale
   files — that's the only new i18n surface a skin needs, since every skin
   reuses the shared `missionControl.*` namespace for actual content.

No code path currently supports this outside the three shipped skins; this
is what it would take, not a hidden extension point.
