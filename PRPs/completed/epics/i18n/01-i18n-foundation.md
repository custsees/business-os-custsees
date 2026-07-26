# PRP 01 — i18n foundation (next-intl wiring + locale resolution)

> **Status: ✅ Implemented (2026-07-18).** All acceptance criteria below are met.
> One deviation from the file list: the locale cookie is propagated from
> `src/proxy.ts` (Next 16 renamed `middleware.ts` → `proxy.ts`, and a real
> `proxy.ts` with live auth logic already existed — a new `src/middleware.ts`
> breaks the build if both files are present). See `docs/I18N.md` for the
> as-built guide.

## Goal

Stand up `next-intl` in the App Router, resolve the active locale (per-user →
header → default `es`), expose `t()` in server and client components, provide
date/number/currency formatters, and add a language switcher — with **zero visible
change** when locale is `es`.

## Context (verified)

- Next 16 App Router (`package.json`: `next ^16`); no i18n today
  (`next.config.ts` has no locale block).
- Layout composition lives in `src/app/(main)/layout.tsx` + `src/app/layout.tsx`.
- Auth/session is available server-side (Supabase SSR); `profiles` is the natural
  home for a per-user `locale`.

## Files to create / modify

```
package.json                          # add next-intl
src/i18n/config.ts                    # LOCALES=['es','en'], DEFAULT_LOCALE='es'
src/i18n/request.ts                   # next-intl request config: resolve locale + load messages
src/i18n/getLocale.ts                 # server: profiles.locale ?? Accept-Language ?? 'es'
src/middleware.ts                     # set/propagate the locale cookie (no path prefix)
src/messages/es.json                  # seed catalog (namespaced, starts ~empty)
src/messages/en.json                  # parallel keys, English values
src/app/layout.tsx                    # wrap children in <NextIntlClientProvider> with resolved messages
src/shared/components/LanguageSwitcher.tsx   # writes profiles.locale + cookie, re-renders
src/features/*/lib/format.ts          # thin wrappers over Intl.DateTimeFormat / NumberFormat bound to locale
next.config.ts                        # next-intl plugin
```

## Design decisions

1. **Locale precedence**: authenticated `profiles.locale` → `Accept-Language`
   (intersected with `LOCALES`) → `DEFAULT_LOCALE` (`es`). Resolved once per request
   in `src/i18n/request.ts`; the cookie mirrors it for client transitions.
2. **No path prefix** (`localePrefix: 'never'` equivalent): routes stay
   `/board`, `/chat`, … so existing links, the desktop deep-links (`:3218`), and
   `SidebarNav`/`permissions.ts` need no changes. Locale rides a cookie/header.
3. **Server + client parity**: server components use `getTranslations()`; client
   components use `useTranslations()`. One provider at the root layout hands the
   resolved message bundle to the client tree.
4. **Formatters bound to locale**: replace ad-hoc `toLocaleString`/manual date
   formatting with `Intl.*` wrappers that receive the active locale + the relevant
   timezone (`FINANCE_TZ`/`DAEMON_TZ`). Currency stays MXN-based per
   `docs/FINANCES.md` until PRP 03 revisits it; formatting is locale-aware now.
5. **Catalog shape**: ICU JSON, namespaced `feature.area.key`
   (e.g. `chat.header.newConversation`). `es.json` is the source of truth for keys;
   `en.json` mirrors them. A missing key falls back to `es` (and warns in dev).
6. **`profiles.locale`** column: added by the multi-agent epic's migration if that
   ships first; otherwise add an idempotent migration here.

## Acceptance criteria

- `npm run build` green; with locale `es` the UI is pixel-identical to today.
- A handful of piloted strings (e.g. the chat header + one button) render from the
  catalog: `es` shows Spanish, switching to `en` shows English, no reload glitch.
- Server-rendered and client-rendered strings both localize (no hydration mismatch).
- Switching language persists to `profiles.locale` and survives reload + a new
  session on the same account.
- Dates/currency in the piloted area format per the active locale + configured TZ.
- Desktop deep-links and existing routes still resolve (no `/en` prefix introduced).

## Verification

```bash
npm install && npm run build
# toggle LanguageSwitcher es⇄en; confirm the piloted strings + a formatted date change
# confirm profiles.locale row updates
```
