# PRP 01 — Design tokens & i18n debt

> **Status: 📝 PROPOSED**
>
> Closes findings **F1**, **F2**, **F3** from the epic README.

## Goal

Make the accent colors both surfaces are written in actually exist, and put the
radial map back under the same i18n rule as the rest of the app instead of
outside it.

## Part A — move `copper` / `ivory` onto house tokens (F1)

### The evidence

```
$ grep -r -- '--copper\|--ivory' src/          # 0 definitions
$ # .next/static/chunks/3gb52aomu40ut.css
  .text-copper   ×0      .bg-copper  ×0
  .border-copper ×0      .bg-ivory   ×0
  --copper       ×0
  .text-muted    ×19     .text-gold  ×1        # control: the scan works
```

33 dead utility classes across 7 files, plus `Spokes.tsx:40,41,116`
`fill="var(--copper)"` (undefined custom property in `fill` → initial value,
black).

### Why the fix is not "add the tokens"

`PRPs/completed/epics/autonomy-map/README.md:116`, under *what the owner
decided*:

> Two conflicts with the original's design, both resolved in our favour per
> §6/§11.3: its **dark-first ivory/copper/dot-grid language is replaced by our
> token system**, and its `localStorage` per-browser state becomes
> per-installation Supabase state.

`PRPs/epics/autonomy-radial-map/README.md:4` repeats it — "adopting our internal
design system and color tokens". Declaring `--copper` would be the two-line fix
and would reverse a decision the owner already made. These classes are the
rejected palette leaking back in.

### This sweep was already started and abandoned

`map-theme.ts` did not merely happen to use the right tokens — it was
**migrated**, by commit `fca29f4` ("support light/dark theme node styling"):

```
-        fill: 'var(--ivory)',
-        stroke: 'color-mix(in srgb, var(--ivory) 25%, transparent)',
+        fill: 'var(--foreground)',
+        stroke: 'color-mix(in srgb, var(--foreground) 30%, transparent)',
-        iconColor: '#181a24', // --badge-glyph
+        iconColor: 'var(--background)',
```

That is precisely the change this PRP asks for, already made and shipped. The
same commit converted `Spokes.tsx`'s orbit circles from `currentColor` to
`var(--foreground)` — and left that same file's three `fill="var(--copper)"`
untouched. So the bug was found once, fixed in one file, and dropped mid-sweep.

This PRP finishes it. `map-theme.ts` is both the precedent and the style guide:
`var(--foreground)` + `color-mix(in srgb, var(--foreground) N%, transparent)`,
theme-reactive in both modes.

### Requirements

1. **Map each call site onto an existing token.** Proposed, to be confirmed
   against the design system rather than assumed:
   - `copper` (accent: links, skill dots, progress) → `gold` — `--gold #ff9101`
     is the house's warm accent and the nearest role match to `--copper #C58B5F`.
     Alternatively `brand`/`primary` if the reviewer reads these as interactive
     rather than decorative. Decide once, apply everywhere.
   - `ivory` (node fill + text) → `foreground`. Not a proposal — `fca29f4`
     already made this exact substitution in `map-theme.ts`; match it.
   - `Spokes.tsx:40,41,116` `fill="var(--copper)"` → `var(--gold)`, which is
     declared and resolves.
2. **Do not add `--copper` / `--ivory` to `globals.css`.** If the reviewer
   decides the map genuinely needs a warm accent the house system lacks, that is
   a design-system change with its own decision record — not a side effect of a
   bug fix.
3. **`Ambience.tsx:35`'s `bg-ivory`** is on a `mix-blend-screen` star field.
   `bg-foreground` inverts it in light mode (dark ink screened over a light
   background disappears). Give the star field its own explicit treatment.
4. **Check the dot-grid too.** The same locked decision rejected the reference's
   dot-grid background alongside its palette. Confirm no part of the map
   reintroduced it.

### Acceptance

- `grep -r 'copper\|ivory' src/features/autonomy` returns nothing.
- `npm run build`, then the emitted CSS contains the replacement utilities
  (`.text-gold` et al.) at the expected counts.
- `/autonomia?view=skills` shows an accented title, count pill, requires row and
  focus rings; `/autonomia?view=map` shows an accented hub core and spoke
  particles — in **both** themes.

## Part B — the map rejoins the i18n rule (F2)

### The evidence

Commit `a717050` appended `'src/features/autonomy/components/map/'` to
`ALLOWLIST_FILES` in `scripts/i18n-lint.mjs`. The list's own header (lines
19-24) scopes it to surfaces predating the i18n sweep. The map is not one.

Untranslated strings currently shipping:

| File | Line | String |
|---|---|---|
| `MapView.tsx` | 73 | `Volver a Vista General` |
| `MapView.tsx` | 85 | `title="Anterior departamento"` |
| `MapView.tsx` | 96 | `title="Siguiente departamento"` |
| `MapView.tsx` | 127 | `Haz clic en un departamento o arrastra para rotar la rueda` |
| `MapView.tsx` | 128 | `Haz clic en un job para ver sus detalles o en el centro para volver` |
| `MapView.tsx` | 57-59 | `State:` / `Scale:` / `Angle:` (debug overlay — see req. 4) |
| `DepartmentHub.tsx` | 138 | `title="… (Click para desplegar / Click to dive)"` |
| `DepartmentHub.tsx` | 148 | `Sin skills` |
| `DepartmentHub.tsx` | 186 | `title="… Click para desplegar / Mantén presionado y arrastra para mover / Doble clic para restablecer"` |
| `FanView.tsx` | 171 | `title="… Click para volver a Vista General"` |
| `FanView.tsx` | 180 | `← Volver` |
| `JobNodeMap.tsx` | 120 | `title="… Click para abrir / Mantén presionado y arrastra para mover / Doble clic para restablecer"` |
| `JobNodeMap.tsx` | 174 | `title="Skill: … Click para ver en Catálogo"` |

### Requirements

1. **Add an `autonomy.map` namespace** to `src/messages/es.json` and
   `src/messages/en.json` at full key parity. Suggested shape:
   ```
   autonomy.map.backToOverview        autonomy.map.prevDepartment
   autonomy.map.nextDepartment        autonomy.map.hintSky
   autonomy.map.hintFan               autonomy.map.diveHint
   autonomy.map.noSkills              autonomy.map.dragHint
   autonomy.map.resetHint             autonomy.map.openJob
   autonomy.map.skillTooltip
   ```
   The bilingual `"X / Y"` `title` strings collapse to one string per locale —
   they were a workaround for having no catalog.
2. **Route every string through `useTranslations('autonomy.map')`.** `FanView.tsx`
   already imports `useTranslations` and never calls the result; wire it or drop
   the import.
3. **Delete `'src/features/autonomy/components/map/'` from `ALLOWLIST_FILES`.**
   This is the acceptance criterion that matters: the lint must pass *without*
   the exemption.
4. **Remove the debug overlay** (`MapView.tsx:55-60`, the State/Scale/Angle
   badge). It is developer instrumentation on a user-facing surface; translating
   it would be the wrong fix.

### Acceptance

- `npm run i18n:lint` passes with the map entry gone from the allowlist.
- Switching locale to `en` on `/autonomia?view=map` leaves no Spanish on screen,
  including inside `title` tooltips.

## Part C — the three strings the lint cannot see (F3)

`JSX_TEXT_RE` (`scripts/i18n-lint.mjs:73`) is `/(?<!=)>([^<>{}\n]+)</g` and runs
per line, so JSX text on its own line is invisible to it.

1. **`SkillDrawer.tsx:245, 251, 257`** — `Live`, `Dev`, `Plan` are bare English.
   Add `autonomy.skills.drawer.statusLive` / `statusDev` / `statusPlan` to both
   catalogs and use them.
2. **`SkillDrawer.tsx:238`** — `job.autonomy.toUpperCase()` injects the raw enum
   (`AUTONOMOUS` / `ASSISTED` / `MANUAL`) into the translated
   `drawer.autonomyLevel` sentence. Map it through the existing autonomy labels
   the board already uses (`autonomy.board.*` — reuse, don't duplicate).
3. **`match-skill-coverage.ts:83`** — `` `${deckSkill.invocations} uses` `` is
   user-visible copy built in a lib. Return the raw count on
   `FulfillmentLink.detail` (or a `{ key, values }` pair) and format it in
   `SkillCoverageBadge` / `SkillDrawer`, which already have `t`.
4. **Close the blind spot.** Make the lint see multi-line JSX text — scan the
   file as one string with a `\n`-tolerant pattern, or add a second pass for
   lines that are bare text between two JSX lines. Confirm the fix by reverting
   one of the three strings above and watching the lint fail.

### Acceptance

- `npm run i18n:lint` flags a deliberately re-broken `SkillDrawer.tsx:245`, then
  passes once fixed.
- No English literals remain in the Spanish skills drawer.

## Deliverables

- `src/features/autonomy/components/{map,skills}/*.tsx` — 33 classes + 3 SVG fills onto house tokens (no `globals.css` change).
- `src/messages/{es,en}.json` — `autonomy.map.*`, three `autonomy.skills.drawer.*` keys.
- `src/features/autonomy/components/map/*.tsx` — translated, debug badge gone.
- `src/features/autonomy/components/skills/SkillDrawer.tsx`,
  `src/features/autonomy/lib/match-skill-coverage.ts`.
- `scripts/i18n-lint.mjs` — allowlist entry removed, multi-line text detected.
