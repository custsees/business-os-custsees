# Epic — Internationalization (i18n) across the product

Make Business OS **translatable** so the same codebase can ship to a Spanish
household, an English company, or any other locale, without forking strings. Today
the product is **Spanish-hardcoded**: UI copy, module labels, notification text,
and several daemon-side strings are literal Spanish in the source. This epic
introduces an i18n foundation, externalizes the strings, and extends locale to the
non-UI surfaces (agent, dates, currency, push).

> The house rule (`AGENTS.md`) is "Spanish is the product's first language." That
> stays true: **Spanish remains the default locale.** i18n adds others alongside
> it; it does not English-ify the product.

## Why (verified ground truth)

| Fact | Evidence |
|---|---|
| No i18n library anywhere (`next-intl`/`i18next`/`react-intl` absent) | `grep` over `src/` + `package.json` — zero hits |
| No locale routing/config | `next.config.ts` has no `i18n`/locale block |
| ~108 `.tsx` components, dozens with literal Spanish JSX text, `placeholder=`, `title=`, `aria-label=` | `src/features/**`, `src/app/**` |
| Module/taxonomy labels are literal Spanish | e.g. `src/shared/constants/cron-taxonomy.ts` (`'Sentinels'`, `'centinelas'`) |
| Dates/currency assume MX locale/timezone | `FINANCE_TZ=America/Mexico_City`, MXN base (`docs/FINANCES.md`) |
| The **agent already replies in the user's language** | `daemon/src/agent/system-prompt.ts:12` ("Respondes en el idioma del usuario") |
| But daemon-emitted fixed strings are Spanish | `daemon/src/agent/commands.ts` (model/effort replies), error messages |

So the model's *free-text* output is already multilingual; what's hardcoded is the
**chrome** (UI labels, buttons, system messages, notification templates).

## Fixed decisions

| Decision | Choice |
|---|---|
| Library | **`next-intl`** — first-class App Router (Next 16) support, server + client components, ICU message format, no route rewrite required (locale via cookie/header). |
| Default locale | `es` (Spanish). Ship `es` + `en` catalogs in v1; add locales by dropping a JSON file. |
| Locale source | Per-user `profiles.locale` (falls back to `Accept-Language`, then `es`). One reserved column added in the multi-agent migration; this epic uses it. |
| Message format | Namespaced ICU JSON catalogs under `src/messages/<locale>.json`, keyed `feature.component.key`. |
| Routing | **No `/en/*` path prefix** in v1 (keeps existing routes + desktop deep-links stable). Locale is a cookie/header the middleware resolves. Revisit prefixing only if SEO needs it. |
| Enforcement | `npm run i18n:lint` (a regex-based guard, `scripts/i18n-lint.mjs`) flags new hardcoded user-facing strings. Run manually today — not yet wired into CI. |

## PRPs

| PRP | Package | Depends on | Status |
|---|---|---|---|
| [01-i18n-foundation.md](01-i18n-foundation.md) | `next-intl` wiring, locale resolution (cookie/header/profile), provider, formatters, `es`/`en` skeleton, language switcher | — | ✅ Done (2026-07-18) |
| [02-string-externalization.md](02-string-externalization.md) | Extract hardcoded UI strings into catalogs across all surfaces; key conventions; regression-guard script | 01 | ✅ Done for 8 surfaces (2026-07-18) — see below |
| [03-locale-beyond-ui.md](03-locale-beyond-ui.md) | Daemon/agent locale, taxonomy labels, date/number/currency formatting, push/notification templates, per-user locale → daemon | 01, 02 | Not started |

Each PRP leaves the app building green (`npm run build`) with Spanish output
unchanged when locale = `es`.

### PRP-02 actual scope (re-negotiated from the estimate above)

The original ~108-component estimate undercounted the real scope (~300+ strings
once measured). PRP-02 shipped as a full sweep of **8 surfaces**: Chat, Board/Tasks,
Calendar, Finances, Brain (`/segundo-cerebro`), Ops/Cron, Settings, Auth —
`src/messages/{es,en}.json` (~945 keys, parity-checked) plus
`scripts/i18n-lint.mjs` (`npm run i18n:lint`), a deliberately simple regex-based
regression guard (not `ts-morph`, by explicit choice).

**Not yet migrated** — Canvas/Draw3 (`features/draw`, `features/draw3`), the
Command Center voice HUD (`features/command-center`), the Conversations feed
(`features/conversations`), Notifications (`NotificationBell.tsx`), the global
Search dialog (`SearchDialog.tsx`), and shared `Header.tsx` /
`RuntimeStatusPill.tsx` / `KeyboardShortcutsHelp.tsx`. These are allowlisted in
`scripts/i18n-lint.mjs` so the guard passes cleanly; they're natural scope for a
PRP-02b if/when prioritized. `CalendarGrid.tsx`/`CalendarHeader.tsx` are
confirmed dead code, deliberately excluded rather than migrated.

See `docs/I18N.md` for the full picture (conventions, how to add a string/locale,
what the lint guard does and doesn't catch).

## Non-goals

- Machine-translating the catalogs (v1 ships human `es`, and `en` seeded then
  reviewed — wire the plumbing, not the translations).
- RTL layout support (add when a RTL locale is actually targeted).
- Localizing user-authored content (tasks, notes) — only product chrome.
