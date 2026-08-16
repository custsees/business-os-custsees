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
