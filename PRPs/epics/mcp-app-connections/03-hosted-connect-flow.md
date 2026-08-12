# PRP 03: The Hosted Connect Flow

> **Epic:** MCP App Connections (`mcp-app-connections`)
> **Status:** Not started.
> **Dependencies:** PRP 01 (client + schema), PRP 02 (the card that gets the
> button).
> **Branch:** `feat/composio-connect-flow`, off `main` after 02 merges. Commit
> by phase (routes → confirm modal + button → return round-trip + polling →
> disconnect → i18n/docs), PR to `main` when done.

---

## Goal

Make `+ Connect` real, in exactly the three steps the reference screenshots
show and no more:

1. Click **Connect** on a card → a small confirm modal: what the app is, that
   they will be redirected to authorize, `Cancel` / `Authorize`.
2. Click **Authorize** → the browser goes to Composio's hosted page
   ("Secured by Composio"), which hands off to the provider's real consent
   screen.
3. Come back → the card says **Connected**.

Plus the honest inverse: a `Disconnect` that actually revokes.

## Ground truth

- **Use `connectedAccounts.link()`, not `initiate()`.** Composio is retiring
  `initiate()` for Composio-managed OAuth (new orgs 2026-05-08, all orgs
  2026-07-03). `link()` returns the same `{ id, redirectUrl }` shape, provides
  the hosted page the screenshots show, and permits multiple accounts by
  default. `initiate()` stays correct only for custom auth configs and
  non-OAuth schemes — neither of which this epic uses. Getting this wrong
  produces code that works today and breaks on a published date.
- `src/app/api/calendar/oauth/{start,callback,status,disconnect}/route.ts` —
  **this repo already has a working OAuth round-trip and this PRP should look
  like it.** Four routes with those exact four responsibilities. Read all four
  before writing new ones; the naming, the gating, and the redirect-back
  convention are all established.
- `IntegrationsTab.tsx:116-180`'s `GoogleCalendarCard` — the return round-trip
  pattern on the UI side: a `useEffect` reads `?calendarConnected` /
  `?calendarError` from `useSearchParams()` and fires a toast, with a mapped
  error key per failure (`forbidden`, `access_denied`, `state_mismatch`,
  generic). Mirror this shape for `?appConnected` / `?appError`.
- `src/lib/site-url.ts` — how this app computes its own absolute URL for
  OAuth callbacks. Use it; do not reconstruct a base URL from headers.
- `src/features/custom-actions/components/ActionSetupFlow.tsx` — the existing
  multi-step connection UI. Read it for modal conventions (focus handling,
  dismissal, toast usage) so this flow does not invent a second dialect.
- `AGENTS.md`'s Connected Actions operator rule — extend, do not contradict:
  agents may use an active connection, never create or authorize one. This
  flow is browser-only, owner/admin-only, by construction.

## Design

### Routes

All `isOwnerOrAdmin()`-gated except the callback, which is gated by its own
`state` parameter (the browser arrives from Composio without a same-site
context guarantee — the state token is what authenticates it, exactly as
`calendar/oauth/callback` already does).

**`POST /api/composio/connections`** — body `{ toolkitSlug }`.

1. `resolveAuthConfigId(toolkitSlug)` (PRP 01's `auth-configs.ts`) — resolve
   or create the toolkit's Composio-managed auth config. Composio-managed is
   the default path (decision 1's whole point: no per-provider OAuth app to
   register). Cache the resolved id on the row.
2. `getInstallationUserId()` from the singleton (PRP 01).
3. Upsert a `composio_connections` row in state `pending`, snapshotting
   `display_name`.
4. Generate a `state` token, store it against the row (short TTL — a
   `state_token` + `state_expires_at` column pair, or a dedicated table; the
   calendar flow's existing choice is the precedent to follow).
5. `composio.connectedAccounts.link(userId, authConfigId)` with the callback
   URL carrying `state`.
6. Return `{ redirectUrl }`. **Return it; do not redirect server-side** — the
   modal needs to set `window.location` itself so a popup blocker or a slow
   network shows the customer a spinner, not a dead page.

**`GET /api/composio/connections/callback`** — Composio returns here.

Validate `state` (mismatch ⇒ redirect back with `?appError=state_mismatch`,
never a 500). Confirm the connected account with Composio, write
`connected_account_id` and `state='connected'`, then redirect to
`/capabilities?tab=mcp&appConnected=<slug>`. On provider denial, redirect with
`?appError=access_denied` and set the row to `failed` with `last_error_code`.

The row is left **`is_active: false`** here. Connecting an account and
granting the fleet its actions are two different decisions — PRP 04 owns the
second, and this separation is what makes decision 5's safe defaults
enforceable rather than aspirational.

**`GET /api/composio/connections/[slug]/status`** — for polling. Returns
`{ state, isActive }`.

**`DELETE /api/composio/connections/[slug]`** — revoke at Composio, then set
`state='revoked'`, `is_active=false`, and clear the MCP envelope. Keep the
row: an audit trail of what was once connected is worth more than a clean
table, and PRP 04's re-connect path reuses it.

> **Order matters on disconnect.** Revoke remotely *before* clearing locally.
> If the remote call fails, leave the row alone and surface the error — a row
> that says `revoked` while Composio still holds a live token is the one
> outcome that is worse than a failed disconnect.

### UI

- `AppCard` gains `+ Connect` (state `null`/`failed`/`revoked`) or a
  `Disconnect` affordance (state `connected`), matching
  `GoogleCalendarCard`'s existing connect/disconnect button treatment
  including its red destructive hover.
- `components/ConnectAppModal.tsx` — the confirm dialog from screenshot 3:
  logo, name, description, one line of plain-language explanation ("You will
  be redirected to authorize access. Once authorized, this integration will be
  available for your agents."), `Cancel` / `Authorize`. `Authorize` calls
  `POST`, then `window.location.href = redirectUrl`, showing a
  `Connecting…` state (screenshot 1's own footer) until navigation happens.
- Return handling in `AppCatalogGrid`: a `useEffect` on `?appConnected` /
  `?appError` fires a toast, `refresh()`es the catalog, and strips the params
  with `router.replace(..., { scroll: false })` — the same cleanup
  `IntegrationsTab` does for the action-setup round-trip at `:294`.
- Polling: only while a card is `pending` and only from the returned tab.
  Poll `status` a bounded number of times (≈10 × 2s) then stop and show the
  `pending` chip with a manual retry. **No unbounded interval** — the
  `autonomy-map-hardening` epic already had to fix an idle loop that never
  parked, and that lesson is cheaper to reuse than to relearn.

### Desktop (decision 14)

The Tauri build has no browser session and `AGENTS.md` requires owner data to
flow through server-side API routes there — so the desktop app does **not**
run OAuth in-process.

`ConnectAppModal`'s `Authorize` branches on the runtime: on web it sets
`window.location`; on desktop it hands `redirectUrl` to the OS browser (Tauri's
shell-open) and switches to a "Finish connecting in your browser" state that
polls `GET /api/composio/connections/[slug]/status` on the same bounded
schedule as the web path. When the poll reports `connected`, the modal
advances exactly as it would on web.

Everything else is unchanged: the callback lands on the web app, writes
Supabase, and the desktop client simply observes the result. Reuse whatever
desktop-detection helper `src/lib/desktop-auth.ts` already establishes rather
than sniffing the user agent.

### What happens next

On a successful connect, PRP 04's action modal opens immediately. Until PRP 04
exists, this PRP ends at a `Connected` badge with a note in the card that
actions are configured separately — accurate, and it goes away next PRP.

## Files to create / modify

| File | Change |
|---|---|
| `src/app/api/composio/connections/route.ts` | **create** — `POST` |
| `src/app/api/composio/connections/callback/route.ts` | **create** |
| `src/app/api/composio/connections/[slug]/route.ts` | **create** — `DELETE` |
| `src/app/api/composio/connections/[slug]/status/route.ts` | **create** |
| `src/lib/composio/connections.ts` | **modify** — link/confirm/revoke helpers, state tokens |
| `supabase/migrations/20260812010000_composio_connection_state_token.sql` | **create**, only if PRP 01's table did not already carry the state columns |
| `src/features/mcp-connections/components/{ConnectAppModal,AppCard,AppCatalogGrid}.tsx` | **create / modify** |
| `src/features/mcp-connections/hooks/useComposioConnection.ts` | **create** — connect/disconnect/poll |
| `src/messages/{es,en}.json` | **modify** |
| `docs/CAPABILITIES.md` | **modify** — document the flow |

## Verification plan

**Automated**

- `npm run typecheck`, `npm run build`, `npm run i18n:lint`
- `grep -rn "connectedAccounts.initiate" src/` returns **nothing** — the
  ground-truth trap, mechanically checked
- Unit-test the state-token validation (valid, expired, mismatched, missing)
  as a pure function, the way `setup-params.test.ts` covers its equivalent

**Manual / by inspection**

- Connect → hosted page → return → `Connected`, in three clicks
- Denying consent at the provider returns a real error toast and a `failed`
  card, not a spinner forever
- A tampered `state` redirects with `state_mismatch` and writes nothing
- `Disconnect` revokes remotely first; simulating a remote failure leaves the
  row `connected` and surfaces the error
- A `member` session sees no Connect/Disconnect affordance and gets 403 from
  every route
- On the desktop build, `Authorize` opens the **system browser** (not an
  in-app webview), and the modal completes on its own once the poll sees
  `connected` — decision 14
- Grep the callback's redirect and every response body: no token, no
  `redirectUrl`, no Composio id beyond the opaque slug reaches a log

**Cannot verify here:** the entire live OAuth round-trip — no Composio key, no
browser. This is the epic's designated smoke test. If `link()`'s response
shape or the hosted page's return contract differs from what is written above,
**stop and re-scope** rather than patching around it, per the epic README.
