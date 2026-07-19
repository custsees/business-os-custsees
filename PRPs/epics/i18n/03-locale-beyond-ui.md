# PRP 03 — Locale beyond the UI (agent, formatting, notifications)

> **Status: ✅ Done (2026-07-18).** All four design decisions shipped:
> user-locale → daemon turn (`locale` in the `/chat/stream` and `/chat` JSON
> body, resolved app-side via `getLocale()`, no client change needed),
> `daemon/src/i18n.ts` (small `Record<Locale,...>` map — deliberately not a
> framework) covering `/model`/`/effort` replies + descriptions + the
> interrupt message, per-**recipient** push notification localization (3 call
> sites), and currency/date formatting — the last one turned out to already be
> done, built ahead of schedule during the Finances surface pass in PRP-02
> (`src/lib/format/{currency,date}.ts`). One deviation from the file list
> below: no changes were needed in `src/app/api/notifications/send/route.ts`
> itself (it's a dumb fan-out; the composing callers own localization) or
> `daemon/src/agent/system-prompt.ts`'s AGENT_MD-reading cache structure beyond
> splitting it from the now-per-locale prompt string. See `docs/I18N.md`'s
> "Locale beyond the UI" section for the as-built guide.

## Goal

Carry locale into the non-UI surfaces: the daemon's fixed strings + the acting
user's locale for the agent, locale-correct date/number/currency everywhere, and
localized push/notification/email templates. After this, a household or company
can run the whole product — screen, agent, and phone alerts — in one language.

## Context (verified)

- The agent **already** replies in the user's language
  (`daemon/src/agent/system-prompt.ts:12`), so free-text is handled. What's fixed
  Spanish is the daemon's **own** copy: `/model`/`/effort` replies and error
  strings (`daemon/src/agent/commands.ts`), and template-y app-side text.
- Push goes through `POST /api/notifications/send`; VAPID templates + the
  post-turn push copy are app-side.
- Finance is MXN-based, `FINANCE_TZ`/`DAEMON_TZ` default `America/Mexico_City`
  (`docs/FINANCES.md`, `.env.example`). Calendar/cron project in `DAEMON_TZ`.
- Turns already carry a `context` field app→daemon (`/chat/stream`), and PRP-02 of
  the multi-agent epic threads user metadata — the vehicle for locale.

## Files to create / modify

```
src/app/api/chat/stream/route.ts      # include the user's locale in the turn payload (context/meta)
daemon/src/config.ts                  # DEFAULT_LOCALE (fallback for cron/system messages)
daemon/src/agent/system-prompt.ts     # state the user's locale explicitly when known
daemon/src/agent/commands.ts          # localize /model,/effort,error replies via a tiny message map
daemon/src/i18n.ts                    # minimal locale→strings map for daemon-emitted copy
src/features/notifications/**         # localize push/notification templates by recipient locale
src/app/api/notifications/send/route.ts   # resolve recipient profiles.locale → localized title/body
src/features/*/lib/format.ts          # finalize currency/date formatting (locale + currency code)
docs/FINANCES.md, docs/I18N.md        # document currency/locale interaction
```

## Design decisions

1. **User locale → agent**: the app sends the acting user's locale with each turn
   (in `context` or a `meta.locale`); the system prompt names it explicitly
   ("Responde en `<locale>` salvo que el usuario cambie de idioma"). This makes the
   already-multilingual model deterministic instead of guessing from the message.
2. **Daemon copy** (small, closed set): `/model`, `/effort`, interrupt/error, cron
   summaries. A tiny `daemon/src/i18n.ts` map (`es`/`en`) — **not** a full i18n
   framework in the daemon; the surface is a dozen strings. Falls back to
   `DEFAULT_LOCALE`.
3. **Notifications localized per recipient**: push/notification titles+bodies
   resolve the **recipient's** `profiles.locale`, not the sender's — a bilingual
   household gets each person's alerts in their own language.
4. **Formatting**: currency stays **MXN-based aggregates** (documented invariant),
   but *display* formats with the active locale (`Intl.NumberFormat(locale, {style:
   'currency', currency})`). Decouple "base currency for math" (MXN) from "display
   locale" so an `en-US` user still reads correct MXN figures, formatted their way.
   Dates/times format with locale + the configured TZ.
5. **Cron/system-origin messages** (no user in scope) use `DEFAULT_LOCALE`.

## Acceptance criteria

- An `en` user's turn: the agent responds in English *and* daemon replies
  (`/model`, errors) are English; an `es` user gets Spanish — same daemon build.
- A push to an `en` recipient arrives with English title/body; to an `es`
  recipient, Spanish — driven by each recipient's `profiles.locale`.
- Finance figures show correct MXN amounts formatted per locale (`$1,234.56` vs
  `1.234,56` conventions) without changing the underlying MXN math.
- Calendar/cron times render in the user's locale + configured TZ.
- No user locale available (cron/system) ⇒ `DEFAULT_LOCALE`, nothing blank.

## Verification

```bash
npm run typecheck && npm run typecheck -w daemon && npm run build
# set a test profile locale=en, run a turn + trigger a push → English end-to-end
# set locale=es → Spanish end-to-end, same builds
```
