# PRP 01: Three-palette theming

> **Epic:** Mission Control (`mission-control`)
> **Status:** Not started.
> **Dependencies:** none
> **Branch:** `feat/palette-system`, from current `main`.
> **Ships:** three app-wide palettes (`acrylic`, `chartreuse`, `tissue`), each
> with light and dark variants, selectable from Settings. Fully independent of
> Mission Control — valuable and shippable on its own.

---

## Goal

Add a **palette** axis to theming, orthogonal to the existing light/dark/system
mode. A palette changes the app's accent identity; the mode still decides
light vs. dark ground. Default palette reproduces today's look exactly, so an
owner who never opens the picker sees zero change.

## Ground truth (verified 2026-08-15)

- `src/shared/contexts/theme-context.tsx` is the only theme authority.
  `applyTheme()` (line 23) does three things: `root.classList.toggle('dark',
  …)`, `root.dataset.theme = resolved`, `root.style.colorScheme = resolved`.
  `STORAGE_KEY = 'business-os-theme'` (line 15). `ThemeMode = 'light' |
  'dark' | 'system'`, default `'dark'`. Global shortcut Cmd/Ctrl+Alt+T
  (line 77, matched on `e.code === 'KeyT'` — Option+T produces `†` on Mac).
- **`root.dataset.theme` is written but no CSS reads it** — verified by
  grepping the stylesheet. `[data-palette]` is therefore a clean, unused
  sibling attribute.
- **`src/app/layout.tsx` lines 38–51 inline a blocking `themeInitScript`**,
  injected at line 98 via `dangerouslySetInnerHTML`, that *duplicates* the
  resolve-and-apply logic and hardcodes `'business-os-theme'`. It exists to
  kill the first-paint flash. **A palette wired only into the React context
  would flash on every page load** — this script must apply the palette too.
- `src/app/globals.css`: `:root` (line 13) defines ~80 custom properties;
  `.dark` (line 166) overrides ~54. Tokens reach Tailwind v4 through
  `@theme inline` (~line 259), so redeclaring the same names under a new
  selector is enough — no Tailwind config change.
- **Not overridden in `.dark` today** (inherit from `:root`): `--gold`,
  `--gold-bright`, `--gold-dark`, `--brand`, `--brand-rgb`, `--gold-rgb`,
  `--gold-bright-rgb`, `--glass-blur`, `--glass-blur-strong`, every
  `--ease-*` / `--duration-*`, `--success` / `--error` / `--warning`, every
  `--dept-*`, `--autonomy-tier-dark-ink`.
- `src/shared/components/ThemeToggle.tsx` takes `compact` and `binary` props;
  mounted in the sidebar and in Settings.
- `src/app/(main)/settings/page.tsx` is a single file with `SettingsTab =
  'general' | 'workspace'` (line 37). The **Theme** section is inline in
  `general`: a `<section className="solid-card overflow-hidden p-5">` with a
  `Palette` icon, `t(...)` title/subtitle, and `<ThemeToggle />` on the right.
- Dead code found while reading: `theme-context.tsx:100`
  `const themeStorageKey = STORAGE_KEY` — assigned, never exported, never
  used. Remove it as part of touching this file.

## Detailed changes

### 1. Token classification — decide before writing CSS

Hazard 4 in the epic README: split all ~80 tokens into three groups and write
the classification into a comment block at the top of the palette CSS.

| Group | Behavior | Examples |
|---|---|---|
| **Palette-owned** | Redefined by every palette × mode | `--primary*`, `--brand*`, `--gold*`, `--accent-purple`, `--neon-purple`, all `*-rgb` companions, `--glow-*`, `--bubble-user` |
| **Mode-owned** | Redefined per light/dark, same across palettes | `--background`, `--surface*`, `--card*`, `--foreground`, `--muted`, `--border*`, `--code-*`, `--titanium-*`, `--glass-*`, `--rim-light*`, `--shadow-*`, `--depth-*` |
| **Static** | Never changes | `--success`, `--error`, `--warning`, every `--dept-*`, `--autonomy-tier-dark-ink`, all `--ease-*` / `--duration-*` |

`--dept-*` and the semantic status trio stay static deliberately: they encode
identity and meaning (a department's hue, "this failed"), not decoration.
Changing them per palette would make two screenshots of the same board
un-comparable.

### 2. Palette definitions — `src/app/globals.css`

Three palettes, each drawn from one accent family in the supplied moodboard
(warm bone/paper ground, vivid high-chroma accents):

| Palette | Accent family | Reads as |
|---|---|---|
| `tissue` (**default**) | violet / lilac + butter yellow | today's look — `--primary: #683ACC` light, `#8B5CF6` dark, gold secondary. **Byte-identical to current values.** |
| `acrylic` | cobalt / electric blue + hot pink | the glossy resin blocks |
| `chartreuse` | acid lime + coral red | the lime wedge and coral waves |

Structure — palette selectors must **not** live inside the `.dark` block, or
they'd only apply in one mode:

```css
/* light is the bare state; dark layers on top, same as today */
:root { /* mode-owned light + static + tissue palette-owned */ }
.dark { /* mode-owned dark + tissue palette-owned dark */ }

:root[data-palette="acrylic"] { /* palette-owned light */ }
.dark[data-palette="acrylic"] { /* palette-owned dark */ }
:root[data-palette="chartreuse"] { /* … */ }
.dark[data-palette="chartreuse"] { /* … */ }
```

`tissue` needs no `[data-palette]` block — it *is* the bare state, so an
absent or unknown attribute degrades to exactly today's appearance. Write
`data-palette="tissue"` anyway for a truthful DOM.

Every palette must clear WCAG AA for body text on its own ground **in both
modes** — chartreuse on paper is the one at real risk; darken the accent for
text use rather than dropping the palette.

### 3. Context — `src/shared/contexts/theme-context.tsx`

Add alongside the existing mode, without changing its API:

```ts
export type PaletteId = 'tissue' | 'acrylic' | 'chartreuse'
export const PALETTES: readonly PaletteId[] = ['tissue', 'acrylic', 'chartreuse']
const PALETTE_STORAGE_KEY = 'business-os-palette'   // sibling of 'business-os-theme'
```

`applyTheme()` gains `root.dataset.palette = palette`. Context value gains
`palette` + `setPalette`. An unknown stored value falls back to `'tissue'`,
same defensive shape the existing mode read uses (line 41). Delete the dead
`themeStorageKey` line while here.

### 4. Anti-FOUC script — `src/app/layout.tsx`

Extend `themeInitScript` (lines 38–51) to read `business-os-palette` and set
`document.documentElement.dataset.palette` in the same blocking pass, with the
same `try/catch` fallback (the catch arm currently hard-sets dark; it should
also hard-set `'tissue'`). **Skipping this is the single most likely defect in
this PRP** — everything else will look correct while every cold load flashes.

### 5. Settings picker — `src/app/(main)/settings/page.tsx`

A new `<section className="solid-card overflow-hidden p-5">` in the `general`
tab, directly under the existing Theme section, following that section's exact
shape (icon + translated title/subtitle on the left, control on the right).
Three swatch buttons showing each palette's real accent, `aria-pressed` on the
active one, keyboard-operable, labelled by name — never color alone.

Extract to `src/shared/components/PaletteToggle.tsx` rather than inlining, so
the sidebar can adopt it later without a refactor.

## i18n keys

New, both `en.json` and `es.json`:

```
settings.palette.title
settings.palette.subtitle
settings.palette.tissue
settings.palette.acrylic
settings.palette.chartreuse
```

Palette names stay untranslated as proper nouns *only if* they read as names
in both locales — `tissue`/`acrylic`/`chartreuse` do not, so translate them
(e.g. `es`: "Papel", "Acrílico", "Lima").

## Verification Plan

### Automated
```bash
npm run typecheck
npm run i18n:lint
npm run test
npm run build
```

### Manual (requires a browser — not run in this environment)
1. With no stored palette, the app is pixel-identical to `main`.
2. Each palette × each mode (6 combinations) renders coherently — check
   `/board`, `/deck`, `/chat`, `/autonomia` (its `--dept-*` colors must be
   unchanged across all three palettes).
3. **Cold-load with a non-default palette shows no flash** — hard reload with
   cache disabled, watch the first paint.
4. Cmd/Ctrl+Alt+T still toggles light/dark and preserves the palette.
5. Palette survives a reload and a route change; an unknown localStorage value
   falls back to `tissue` without throwing.
6. Swatches are keyboard-reachable with a visible focus ring.

## Deliberately out of scope for this PRP

- Anything Mission Control (PRPs 02–04).
- Removing or altering the light/dark/system toggle (epic decision 5).
- Per-user palette persistence in Supabase — localStorage only, matching the
  existing theme.
