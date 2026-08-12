# PRP 04: Action Selection + Per-Connection MCP Minting

> **Epic:** MCP App Connections (`mcp-app-connections`)
> **Status:** Not started.
> **Dependencies:** PRP 03 (a connection can reach `connected`).
> **Branch:** `feat/composio-action-selection`, off `main` after 03 merges.
> Commit by phase (activation SQL → mint/save routes → actions modal → agent
> grant step → i18n/docs), PR to `main` when done.

---

## Goal

Build screenshot 4 — the post-connect modal listing the app's individual
actions as toggles — and make those toggles mean something: they become the
`allowedTools` of a per-connection MCP server, minted at Composio and stored
encrypted.

This is the PRP that has to satisfy the owner's actual brief, *"make it
simpler for the customer so they do not need to do much,"* without handing a
walk-away customer a fleet that can send mail as them. Decision 5 is the
resolution: **the modal opens already correct.** Reading the list is
optional; every toggle is a deliberate escalation from a safe default.

## Ground truth

- **`activate_daemon_custom_action(...)`**
  (`supabase/migrations/20260809020000_daemon_custom_actions.sql:104-167`) —
  the activation model to mirror rather than reinvent. Note specifically:
  `for update` row lock; `definition_conflict` on a version mismatch;
  `no_effective_grant` when the grant array is empty; and
  `member_exposure_ack_required` when any granted agent is visible to
  `member`. All four failure modes apply here verbatim.
- `src/features/custom-actions/types.ts` — its header comment ("Secret-bearing
  Connection material is intentionally not representable here") and its split
  between `PublicCustomAction` and `SafeCustomActionDetail`. Copy the split.
- `src/lib/custom-actions/crypto.ts` — `encryptConnectionSecret` for the MCP
  URL. Same `credential_unavailable` discipline.
- **Composio's MCP surface, two calls:**
  `composio.mcp.create(name, { toolkits: [{ authConfigId, toolkit }],
  allowedTools })` → a server config with an id, and
  `composio.mcp.generate(userId, mcpConfigId)` → `{ url }` bound to that
  user's connected account. `allowedTools` is what makes the toggles real.
- **The generated URL is not self-authenticating.** MCP API-key enforcement
  (`require_mcp_api_key`) is on by default for orgs created since 2026-03-05;
  a request without a valid `x-api-key` gets `401`. The URL is still
  bearer-grade material and is encrypted regardless — but PRP 05 must send the
  header too, so this PRP stores the URL and *nothing else secret*.
- `src/lib/composio/mutating.ts` (PRP 01) — the `isMutating` classifier that
  decides a toggle's default, including its "unknown ⇒ mutating" rule.
- `src/features/custom-actions/components/ConnectedActionsPicker.tsx` — the
  existing per-agent grant picker. Reuse its interaction pattern for this
  PRP's agent step instead of designing a second one.

## Design

### The modal

`components/AppActionsModal.tsx`, opened automatically on a successful connect
(PRP 03's `?appConnected=` round-trip) and re-openable from a connected card's
`Manage actions`.

Header matches the screenshot: logo, app name, a green `Connected` badge, and
one line — "Manage which actions are available to your agents."

Body: the toolkit's tools from `GET /api/composio/toolkits/[slug]/tools`, each
a row of `displayName` + truncated description + a toggle. With realistic
toolkits running to dozens of actions (the screenshot's Google Calendar list
alone is long enough to scroll), the list needs a search box and grouping by
`isMutating` — **read actions first and on, write actions below and off** —
so the safe default is not just true but *visible*.

A footer summarises state in plain language ("8 read actions enabled · 0
actions that change data") and offers `Enable all read actions` /
`Disable all`. No bulk "enable everything": decision 5 exists to make that a
per-action, per-consequence choice.

Turning on any `isMutating` action reveals a single inline acknowledgment —
one checkbox, naming the concrete consequence and, per decision 12, the real
protection that follows it: *"These actions can send, delete, or change data in
&lt;App&gt;. Your agents will ask you in chat before running one, and scheduled
automations can't run them at all."* Both halves matter — the warning without
the mitigation reads as scarier than the feature is, and the mitigation without
the warning reads as permission to stop reading.

This is the same shape as `member_exposure_ack_required` and is enforced
server-side, not just in the component.

The persisted mutating set is also a **PRP 05 input**, not just UI state: the
daemon reads it to decide which calls need confirmation, and must never
recompute the classification itself. Store it explicitly rather than leaving
it derivable.

### Curated defaults

On first open the selection is precomputed server-side, not in the component:
every non-mutating tool on, every mutating tool off. Persist it immediately
on open, so a customer who connects Gmail and closes the modal still has a
working, read-only Gmail — *doing nothing must produce a good outcome*, which
is what "they do not need to do much" actually requires.

### Agent grants

Below the actions, the second half of the modal: which agents may use this
connection. Decision 6 — **explicit grants only**, no `tools: null`
inheritance. Reuse `ConnectedActionsPicker`'s pattern over the live fleet.

An empty grant list is a legitimate saved state (connected, configured, not
yet given to anyone), but it must **block activation** with
`no_effective_grant`, exactly as custom actions do. The modal says so rather
than silently saving something inert.

### Routes

**`PUT /api/composio/connections/[slug]/actions`** — body
`{ allowedTools: string[], agentIds: string[], mutatingAcknowledged: boolean }`.

Server-side, in order:

1. Re-validate every `allowedTools` entry against the **live** toolkit tool
   list. Never trust the client's idea of what a tool is named — this is the
   same class of gap `software-dev-department`'s fleet-seed test exists to
   catch, where a migration bypassed the app's own validation.
2. Recompute `isMutating` server-side. If any selected tool is mutating and
   `mutatingAcknowledged` is false ⇒ `mutating_ack_required`.
3. `mcp.create()` (or update, if `mcp_config_id` already exists) with the
   validated `allowedTools`.
4. `mcp.generate(installationUserId, mcpConfigId)` → `{ url }`.
5. Encrypt the URL; write the envelope, `allowed_tools`, `mcp_config_id`.
6. Write `composio_connection_ids` onto the granted agents.
7. Set `is_active = true`, `activated_at = coalesce(activated_at, now())`.
8. `forwardToDaemon('/agents/reload', { method: 'POST' })` — best-effort, with
   `AGENTS_CONFIG_REFRESH_MS` as the safety net, exactly as
   `/api/settings/agents` already does. **No daemon restart.**

Steps 3–7 belong in one `security definer` function
(`activate_composio_connection`) for the same reason custom actions did: the
grant write and the activation flip must not be separately observable.

**`GET /api/composio/connections/[slug]`** — the modal's read model. Returns a
`SafeComposioConnection`: state, `isActive`, `allowedTools`, granted agent
ids, `activatedAt`, `endpointConfigured: boolean`. **Never the URL, never the
ciphertext** — the same rule `SafeCustomActionDetail` follows.

### Re-minting

Changing `allowedTools` changes the MCP server's contract, so treat it as a
version bump: `definition_version integer` on the row, incremented on every
successful save, so PRP 05's daemon cache can tell a stale config from a
current one and so a concurrent edit fails `definition_conflict` rather than
silently winning.

## Files to create / modify

| File | Change |
|---|---|
| `supabase/migrations/20260812020000_composio_activation.sql` | **create** — `activate_composio_connection()`, `definition_version`, service-role-only grants |
| `src/app/api/composio/connections/[slug]/actions/route.ts` | **create** — `PUT` |
| `src/app/api/composio/connections/[slug]/route.ts` | **modify** — add `GET` |
| `src/lib/composio/{mcp,connections}.ts` | **create / modify** — mint, encrypt, activate |
| `src/features/mcp-connections/components/AppActionsModal.tsx` | **create** |
| `src/features/mcp-connections/components/AppCard.tsx` | **modify** — `Manage actions`, enabled-action count |
| `src/features/mcp-connections/hooks/useComposioConnection.ts` | **modify** |
| `src/features/mcp-connections/lib/defaults.ts` + `defaults.test.ts` | **create** — curated-default computation, pure and tested |
| `src/messages/{es,en}.json`, `docs/CAPABILITIES.md` | **modify** |

## Verification plan

**Automated**

- `npm run typecheck`, `npm run build`, `npm run i18n:lint`
- `npm test` — `defaults.test.ts` proves: every non-mutating tool defaults on,
  every mutating tool defaults off, an unrecognised verb defaults **off**
  (mutating), and an empty tool list yields an empty, non-crashing selection
- `grep -rn "mcp_url_ciphertext\|mcpUrl" src/features/` returns **nothing** —
  no secret-bearing field reachable from a browser bundle

**Manual / by inspection**

- Connect an app, close the modal immediately ⇒ the connection is active with
  read actions only, and a granted agent can use it. Doing nothing works.
- Toggling a `SEND`-shaped action without acknowledging ⇒ server rejects with
  `mutating_ack_required`, even if the checkbox is bypassed client-side
- Saving with no agents selected ⇒ `no_effective_grant`, nothing activated
- Granting an agent visible to `member` ⇒ the member-exposure acknowledgment
  fires, matching custom actions' behaviour
- Two concurrent saves ⇒ the second gets `definition_conflict`
- `GET /api/composio/connections/[slug]` response contains no URL under any
  field name

**Cannot verify here:** `mcp.create()`/`mcp.generate()` against a real
Composio account, the migration round-trip, and the modal's browser
click-through. If `mcp.generate()` returns anything beyond `{ url }` that is
required to call the server, that is a PRP 05 input — record it in this PRP's
status block before starting 05.
