# PRP 05 — First live-browser pass: three defects the offline verification missed

> **Status:** Done (2026-08-16). Three PRs, each merged to `main`
> independently: #142 (i18n namespace), #143 (corrupted-layout self-heal),
> #144 (`forwardRef` on every skin's tile component).
>
> This PRP exists because PRPs 01–04 all passed `tsc`, `vitest`,
> `i18n:lint` and `next build`, shipped, and the feature **did not work at
> all** for the owner. Its real subject is not any one of the three fixes
> below; it is that this epic's own Verification section declared "no live
> browser click-through is available in this environment" and then treated
> a green build as evidence of a working interaction. See PRP 06 for the
> defect that survived even this round.

## Why it was written

Owner feedback on a screenshot: "not able to move or re-size the
components", then after a first fix "looks everything overlaped", then
after a second "still looks very bad". Three rounds of the same report is
the signal that the fixes were being aimed at guesses rather than at the
running page.

## What was actually wrong

1. **i18n namespace (#142).** `GlanceGrid.tsx` called
   `useTranslations('missionControl.layout')` as if a dotted string were
   namespace shorthand. This codebase's established pattern is
   `useTranslations('missionControl')` + `t('layout.xyz')`. Confirmed real,
   not theoretical, from the dev server's own logs: 720 `MISSING_MESSAGE`
   render crashes in a single session. Both call sites fixed; verified by
   comparing the log before and after HMR picked the change up.

2. **Corrupted persisted layout (#143).** `readPersistedLayout` validated
   the *shape* of a stored layout but not its *sanity*, so an arrangement
   with overlapping or negatively-positioned tiles — which earlier buggy
   code could have written — would be read straight back and rendered.
   Added `isSaneLayout()` (rectangle-intersection overlap check plus
   positive-size/non-negative-coordinate bounds) and made a failing read
   delete the key, so a bad layout self-heals on next load instead of
   persisting forever.

   **Honest note:** this was a real hardening fix, but it was *not* the bug
   the owner was hitting. A completely fresh session with verified-empty
   `localStorage` still reproduced the overlap, which is what disproved the
   corrupted-data theory and forced the next round.

3. **Tile components swallowing react-grid-layout's props (#144).** The
   actual first-order bug. `react-grid-layout`'s `<GridItem>` positions a
   tile by `cloneElement`-ing it with `ref`, `className`, and `style` — it
   reads `child.props.className`/`child.props.style` directly off the
   element and merges its own on top. Every skin's `Widget`/`Tile` helper
   was a plain function component that hardcoded its own `className`/`style`
   and accepted no `ref`, so all of that landed nowhere. Converted all three
   to `forwardRef` with merged `className`/`style`/`...rest`.

   The one tile that always looked right — Widgets' `momentum` — is the one
   written as a raw inline `<section>` instead of going through the shared
   component. That asymmetry was the clue.

## How it was found

The `browse` skill would not start in this environment (repeated "Server
failed to start within 15s"), which is what had made "no live browser" feel
like a fact rather than a tooling gap. Worked around by driving a headless
Chromium directly over the Chrome DevTools Protocol from a plain Node
script (`Runtime.evaluate`, `Page.navigate`, `Page.captureScreenshot`,
`Input.dispatchMouseEvent`), and authenticating by minting a real Supabase
session server-side — `admin.generateLink({type:'magiclink'})` for a
`hashed_token`, then `verifyOtp({token_hash})` on the anon client — and
writing the session into the exact cookie format `@supabase/ssr` expects
(`base64-` + base64url JSON under `sb-<ref>-auth-token`). The first attempt
navigated to the magic link's `action_link` and never established a
session, because `createBrowserClient` hardcodes `flowType: "pkce"`, not
the implicit hash-fragment flow that link assumes.

This is worth recording because it is reusable: **a live browser IS
available in this environment**, and every "no click-through possible"
note in this repo's epics is a tooling limitation, not an environmental
one.

## Verification

`npx tsc --noEmit`, `npx vitest run`, `npm run i18n:lint`, `npm run build`
— all green, as they had also been for the broken versions. The fixes were
verified by reading the live DOM: after #144, all six tiles carried
`react-grid-item`/`react-draggable`/`react-resizable` and a `style`
attribute matching react-grid-layout's own computed position.

**What this round still got wrong:** it stopped at "the `style` attribute
is correct" and never checked the *computed* style, so it reported the
feature fixed while it was still visibly broken. PRP 06 covers what that
missed.
