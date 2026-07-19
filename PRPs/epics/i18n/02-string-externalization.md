# PRP 02 — Externalize hardcoded UI strings + regression guard

> **Status: ✅ Done for 8 surfaces (2026-07-18)** — Chat, Board/Tasks, Calendar,
> Finances, Brain, Ops/Cron, Settings, Auth. `docs/I18N.md` was written per this
> file's own item #3. The CI hook (item in the file list) is now wired —
> `.github/workflows/ci.yml` runs `npm run i18n:lint` alongside `typecheck` and
> `build` on every push/PR to `main`. Canvas/Draw3, Command Center voice HUD,
> Conversations, Notifications, global Search, and some shared chrome are
> **not migrated** — see the epic [README.md](README.md) for the exact list and
> `scripts/i18n-lint.mjs`'s `ALLOWLIST_FILES` for how they're kept from failing
> the guard in the meantime.

## Goal

Move every user-facing hardcoded string in the app (Spanish literals in JSX,
`placeholder`/`title`/`aria-label`/`alt`, toasts, empty states, validation
messages) into the `next-intl` catalogs, and add a CI guard so new hardcoded
strings can't creep back in.

## Context (verified)

- ~108 `.tsx` components; dozens carry literal Spanish text and attribute strings
  across `src/features/**` and `src/app/**`.
- Module/taxonomy labels are literal Spanish constants
  (`src/shared/constants/cron-taxonomy.ts`, nav labels in
  `src/shared/components/SidebarNav.tsx`, status/priority labels in the tasks
  feature).
- The foundation (PRP 01) provides `t()` in server + client components and the
  `es`/`en` catalog files.

## Files to create / modify

```
src/messages/es.json                  # grows to the full key set (source of truth)
src/messages/en.json                  # parallel English values
src/features/**/*.tsx, src/app/**/*.tsx   # replace literals with t('feature.area.key')
src/shared/components/SidebarNav.tsx  # NAV_LINKS labels via t()
src/shared/constants/*.ts             # taxonomy/status/priority label maps → keys, resolved at render
scripts/i18n-lint.mjs                 # flags user-facing literals not wrapped in t() / not in an allowlist
package.json                          # "i18n:lint" script
.github/workflows or knip/CI hook     # run i18n:lint in CI (fail on new literals)
docs/I18N.md                          # key conventions + "how to add a locale" + how to add a string
```

## Design decisions

1. **Extraction order (by surface, each independently shippable)**: nav + shell →
   chat → board/tasks → calendar → finances → brain → ops/cron → settings → auth.
   Do one surface per PR; `es` output must stay identical after each.
2. **Key conventions**: `feature.area.key`, values in ICU. Pluralization via ICU
   `{count, plural, …}`; interpolation via `{name}`. Shared/generic strings
   (buttons: save/cancel/delete) live under a `common.*` namespace to avoid dupes.
3. **Constants that are really labels** (cron taxonomy, task status/priority,
   calendar source kinds) become **key maps** resolved at render time, not literal
   strings — the enum/id stays stable; only the display label localizes.
4. **Don't over-extract**: internal logs, `console.*`, code comments, developer
   error strings, and daemon-internal ids are **not** translated. The lint
   allowlist encodes this so the guard doesn't nag on non-UI strings.
5. **Regression guard**: `i18n-lint.mjs` walks `.tsx` and flags JSX text nodes and
   the four localizable attributes that contain letters and aren't `t()` calls or
   allowlisted. Runs in CI; a new hardcoded string fails the build. This is what
   keeps the product translatable over time, not just at cutover.
6. **`en` values**: seed English then human-review. Missing/`TODO` values fall back
   to `es` (from PRP 01) so an incomplete locale degrades gracefully, never blank.

## Acceptance criteria

- With locale `es`, every migrated surface is visually identical to pre-epic.
- With locale `en`, migrated surfaces render English (no Spanish leakage in the
  migrated surface; `es` fallback only for genuinely untranslated keys, logged).
- `npm run i18n:lint` passes on the repo and **fails** when a test literal is added
  to a component.
- `es.json` and `en.json` have identical key sets (a test asserts parity).
- Adding a third locale = dropping `src/messages/<locale>.json` + registering it in
  `src/i18n/config.ts`; no component edits (proven by adding a stub locale in test).

## Verification

```bash
npm run i18n:lint && npm run build
node -e "const a=require('./src/messages/es.json'),b=require('./src/messages/en.json');/* assert same keys */"
# spot-add a literal to a component → i18n:lint must fail
```
