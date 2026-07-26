# PRP 18 — Command Deck: Library nav items aren't actually indented

> **Status: DONE.**

## Problem

In the Command Deck rail (`/deck`, desktop width), expanding the collapsible
**Library** group (Skills/Agents/Crons) is supposed to show those three items
indented under the "Library" header so it's visually clear they're nested
inside it. The code for this already exists —
`src/features/deck/components/DeckShell.tsx`'s `renderItem(item, nested)`
applies `md:pl-7` when `nested` is true, and `LIBRARY_ITEMS` are rendered with
`nested = true` — but it renders with **no visible indent**. Reported by the
user while using the feature.

## Root cause

`src/app/globals.css:1093-1103` defines `.nav-item` with a `padding` **shorthand**:

```css
.nav-item,
.titanium-menu-item {
  display: flex;
  align-items: center;
  gap: 0.875rem;
  min-height: 2.25rem;
  padding: 0.55rem 0.625rem;   /* <-- sets padding-left too */
  ...
}
```

Tailwind v4 is loaded via `@import 'tailwindcss'` at the top of the same file
(line 8); its generated utility classes (including `.md\:pl-7`) land at that
import point, while `.nav-item` is declared ~1000 lines later in the same
stylesheet. Both selectors have identical specificity (one class, 0-1-0), so
the tie is broken by source order — and `.nav-item`'s `padding: ...` shorthand,
being later, wins and resets `padding-left` back to `0.625rem` on every nav
item, nested or not. The `pl-7` utility is applied (visible in the DOM) but
has no effect.

## Fix

Don't fight Tailwind-vs-custom-CSS cascade order with a same-specificity utility
class. Add a dedicated modifier class scoped under `.nav-item` (two classes,
higher specificity than the bare `.nav-item` shorthand, so it wins regardless
of source order) instead of relying on `pl-7`:

```css
@media (min-width: 768px) {
  .nav-item-nested {
    padding-left: 1.75rem;
  }
}
```

`renderItem()` applies `nav-item-nested` (instead of `md:pl-7`) when
`nested` is true. Desktop-only (`min-width: 768px`, matching Tailwind's `md:`
breakpoint), matching the existing intent — the mobile rail is a compact
horizontal strip where nested/top-level items already read as one flat row.

## Files touched

- `src/app/globals.css` — new `.nav-item-nested` rule.
- `src/features/deck/components/DeckShell.tsx` — `renderItem()` swaps
  `${nested ? 'md:pl-7' : ''}` for `${nested ? 'nav-item-nested' : ''}`.

## Verification

- `npm run typecheck`, `npm run i18n:lint`, `npm run build` — no logic or
  string changes, but run for house-rule compliance.
- Visual: `/deck`, expand Library, confirm Skills/Agents/Crons render
  indented relative to Library/Home/Map/etc at desktop width.
