# PRP-02 — Deck shell + Home dashboard

> **Status: DONE (2026-07-25).** Shipped on `deck-02-shell-home` → fork main →
> origin PR #19. Includes a demo-data mode (header toggle → `?mock=1`) beyond
> the draft, so every widget can be reviewed fully populated. Owner visual
> review pending — feedback may adjust styling in a follow-up.

## Goal

The `/deck` surface exists: sidebar entry, permission gate, the deck's own
secondary rail (Home / Library / Map / Projects / Sessions / Timeline /
Recall), the re-scan button, theme toggle, and a **Home** view with live
charts: activity over time, usage by category, current streak, most-used
skills. This is the phase that sets the "futuristic OS" visual tone every
later view inherits.

## Why

- All chart data already flows from `GET /api/deck/overview` (PRP-01) — this
  phase is purely presentation + navigation.
- `recharts@^3.7.0` is already installed (unused by any surface yet — zero new
  deps). Light/dark theming already exists
  (`src/shared/contexts/theme-context.tsx` + `ThemeToggle.tsx` + `.dark`
  tokens in `src/app/globals.css:133`) — charts just need theme-aware colors
  via CSS variables, not a second theme system.
- The sidebar-organization reference (owner-provided): one top-level entry,
  with grouped child views inside the surface — matches how `/chat` hosts tabs
  today.

## Fixed decisions

| Topic | Decision |
|---|---|
| Route | `src/app/(main)/deck/page.tsx` + sub-views via a `?view=` param (like `/chat?tab=live`) rather than nested routes — one mount, instant view switching, state survives switches. |
| Access | Add `/deck` to `src/lib/permissions.ts` as owner+admin, and to `NAV_LINKS` (`src/shared/components/SidebarNav.tsx:28`) with a suitable lucide icon (e.g. `Radar`). |
| Feature folder | `src/features/deck/` — `components/`, `hooks/`, `lib/`, `types/` per house convention. |
| Data hook | One `useDeckOverview()` hook (SWR-style: fetch on mount, `refresh()` exposed; re-scan calls `POST /api/deck/scan` then `refresh()`), shared by Home and later views via a small deck store (`src/shared/stores` pattern) so switching views doesn't refetch. |
| Look | "Jarvis-grade" = the existing design system pushed harder, not a new one: existing brand tokens/accents from `globals.css`, glass/solid-card surfaces already in use, subtle grid/scanline background on the deck only, number tickers and staggered card entrance via CSS transitions. **No framer-motion dependency** — CSS + the existing patterns. Both themes first-class. |
| Charts | recharts `AreaChart` (activity over time, 30/90d toggle), `BarChart` (usage by category), custom streak flame + top-skills ranked list. Colors from CSS vars so themes just work. |
| Empty states | Every widget renders a designed empty state (new install has no history) — part of "easy to understand for anyone new". |

## Design notes

- **Activity over time**: stacked area — conversations, cron runs, tasks
  completed per day (all from overview payload).
- **Usage by category**: bar chart with a selector — by agent / by tool / by
  surface (`conversations.source`).
- **Streak**: computed server-side (PRP-01) in `CRON_TZ`; Home renders current
  + best streak.
- **Most-used skills**: top 5 with invocation count + last-used relative time;
  clicking one deep-links to the Library card (PRP-03 wires the target).
- **Header**: deck title, `ThemeToggle`, Re-scan button (spinner while
  scanning, toast on success/failure — reuses `useToast`), `scannedAt`
  freshness label.
- Deck rail: collapsible "Library" group (Skills/Agents/Crons) per the
  reference organization; active view highlighted; keyboard navigable.

## Tasks

- [ ] Permissions + `NAV_LINKS` + i18n keys for the nav label.
- [ ] `src/features/deck/components/DeckShell.tsx` — layout: header + rail +
      view outlet; `?view=` routing; mobile: rail collapses to a top tab strip.
- [ ] `src/shared/stores/deck-store.ts` + `src/features/deck/hooks/useDeckOverview.ts`.
- [ ] `src/features/deck/components/home/` — `ActivityChart.tsx`,
      `CategoryUsage.tsx`, `StreakCard.tsx`, `TopSkills.tsx`, `HomeView.tsx`.
- [ ] Re-scan button + toast wiring.
- [ ] Deck-scoped styles (background, card entrance animation, chart theme
      vars) in a `deck.css` imported by the surface — not global.
- [ ] i18n: `deck.*` namespace in `src/messages/{es,en}.json`; `npm run
      i18n:lint` clean (add `/deck` to no allowlist — it ships migrated).
- [ ] Placeholder stubs for the other views (rail entries render "coming in
      PRP-0N" cards) so navigation is complete from day one.

## Acceptance

- Owner sees Deck in the sidebar; member does not (and `/deck` direct-nav
  bounces per permissions).
- Home renders all four widgets with this installation's real data, in es+en,
  in light+dark, at mobile width.
- Re-scan updates `scannedAt` and counts without reload; failure shows an
  error toast, not a blank screen.
- `npm run typecheck && npm run i18n:lint && npm run build` clean.

## Upstream

PR to origin after the phase QA pass. Screenshots (both themes) in the PR body.
