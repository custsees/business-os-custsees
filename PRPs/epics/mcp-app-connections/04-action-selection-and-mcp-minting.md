# PRP 04: Action Selection + Per-Connection MCP Minting

> **Epic:** MCP App Connections (`mcp-app-connections`)
> **Status:** ✅ Implemented (2026-08-12). `activate_composio_connection()`,
> Sessions-based minting/updating, the `PUT .../actions` route, `GET
> /api/composio/connections/[slug]`, and `AppActionsModal` all shipped.
> `npm run typecheck` / `i18n:lint` / `test` (343 passing) / `build` all
> clean. See "Implementation notes" below for corrections and resolved
> ambiguities found while building this.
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
- **Composio's MCP surface is Sessions, not the deprecated `composio.mcp.*`.**
  See the epic README's "Correction (2026-08-12)" section for the full story —
  the installed `@composio/core@0.16.0` package's own shipped docs mark the
  `MCP` class deprecated in favor of `composio.sessions`. The real call:
  `composio.sessions.create(userId, { toolkits: [slug], tools: { [slug]: {
  enable: allowedTools } }, authConfigs: { [slug]: authConfigId },
  connectedAccounts: { [slug]: connectedAccountId }, manageConnections: false,
  mcp: true, sessionPreset: 'DIRECT_TOOLS' })` → a `Session` whose `.mcp.url` /
  `.mcp.headers` **is** the per-connection MCP endpoint. `allowedTools` (via
  `tools.{slug}.enable`) is still what makes the toggles real.
  `manageConnections: false` is required — without it a session may try to
  manage the connection itself, fighting PRP 03's explicit connect flow.
  `sessionPreset: 'DIRECT_TOOLS'` exposes exactly the enabled tools directly
  rather than through Composio's own meta-tool search layer, matching PRP 05's
  tool-search-deferred design at the daemon layer.
- **`session.mcp.headers` is not optional to store.** Whatever auth Composio's
  hosted session endpoint needs is already in that object — this PRP encrypts
  and stores **both** `mcp.url` and `mcp.headers`, not just the URL. That
  means PRP 05's daemon spreads the stored headers verbatim rather than
  constructing its own `x-api-key`, and **the daemon needs no
  `COMPOSIO_API_KEY` of its own** — only the app talks to Composio, which is a
  cleaner boundary than the epic originally assumed.
- **Updating `allowedTools` is `session.update(partialConfig)` on the same
  session id** — not a re-mint. `session.update()` mutates the session's
  `configVersion` in place, which is a useful parallel to (but not a
  replacement for) this PRP's own `definition_version` column below.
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
3. If `session_id` is null (first activation): `composio.sessions.create(
   installationUserId, { toolkits: [slug], tools: { [slug]: { enable:
   allowedTools } }, authConfigs: { [slug]: authConfigId }, connectedAccounts:
   { [slug]: connectedAccountId }, manageConnections: false, mcp: true,
   sessionPreset: 'DIRECT_TOOLS' })`. Otherwise: `session.update({ tools: {
   [slug]: { enable: allowedTools } } })` on the existing session — **not** a
   new session per edit (ground truth above: `session.mcp.url`/`.headers` stay
   valid across an update, only the tool filter changes).
4. Read `.mcp.url` and `.mcp.headers` off the (created or updated) session.
5. Encrypt **both** the URL and the headers object (JSON-stringify headers
   before encrypting — one envelope covers both, or two envelopes if that's
   cleaner given the migration's column shape; implementer's call, but never
   store headers in plaintext, they are exactly as bearer-grade as the URL).
   Write the envelope(s), `allowed_tools`, `session_id`, `is_mutating_map`
   (persist the classification from step 2, per the epic README's decision 12
   note that PRP 05 must not recompute it).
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
headers, never the ciphertext** — the same rule `SafeCustomActionDetail`
follows, extended to cover the headers envelope this correction added.

### Session updates, not re-minting

Changing `allowedTools` is `session.update()` on the same session (ground
truth above) — there is no re-mint step to design. What still needs a version
bump: `definition_version integer` on the row, incremented on every
successful save, so PRP 05's daemon cache can tell a stale config from a
current one and so a concurrent edit fails `definition_conflict` rather than
silently winning. This is **our own** version counter, kept separate from
Composio's session `configVersion` — useful as a sanity cross-check during
implementation, but not a dependency; do not read `configVersion` back from
Composio as this column's source of truth.

## Files to create / modify

| File | Change |
|---|---|
| `supabase/migrations/20260812020000_composio_activation.sql` | **create** — `activate_composio_connection()`, `definition_version`, `session_id`, headers envelope columns, service-role-only grants |
| `src/app/api/composio/connections/[slug]/actions/route.ts` | **create** — `PUT` |
| `src/app/api/composio/connections/[slug]/route.ts` | **modify** — add `GET` |
| `src/lib/composio/{sessions,connections}.ts` | **create / modify** — session create/update, encrypt (url + headers), activate |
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
- `grep -rn "mcp_url_ciphertext\|mcpUrl\|mcp_headers\|mcpHeaders" src/features/`
  returns **nothing** — no secret-bearing field reachable from a browser bundle

**Manual / by inspection**

- Connect an app, close the modal immediately ⇒ the connection is active with
  read actions only, and a granted agent can use it. Doing nothing works.
- Toggling a `SEND`-shaped action without acknowledging ⇒ server rejects with
  `mutating_ack_required`, even if the checkbox is bypassed client-side
- Saving with no agents selected ⇒ `no_effective_grant`, nothing activated
- Granting an agent visible to `member` ⇒ the member-exposure acknowledgment
  fires, matching custom actions' behaviour
- Two concurrent saves ⇒ the second gets `definition_conflict`
- `GET /api/composio/connections/[slug]` response contains no URL, no headers,
  under any field name

**Cannot verify here:** `composio.sessions.create()`/`.update()` against a
real Composio account, the migration round-trip, and the modal's browser
click-through. Two things specifically to confirm on first real use, since
they were derived by reading SDK source rather than exercised: (1) the exact
shape of `session.mcp.headers` — this PRP assumes it is a plain
`Record<string,string>` ready to spread into `McpHttpServerConfig.headers`,
per the type declared in `Session`'s own `.mcp` property; (2) that
`composio.tools.*`'s real per-toolkit listing method matches what PRP 01
guessed (`getRawComposioTools({ toolkits: [slug] })`) — confirm the actual
call before this PRP's action list renders anything. Record findings in this
PRP's status block before starting 05.

## Implementation notes (2026-08-12)

**Ground-truth correction, found before writing any minting code.** This
PRP's own quoted example — `sessionPreset: 'DIRECT_TOOLS'` — is wrong: that
upper-case string is not a valid value. Installing `@composio/core@0.16.0`
and reading its real source (`src/types/toolRouter.types.ts`) shows the
actual wire value is the lower-case `'direct_tools'`, exported as the
`SessionPreset.DIRECT_TOOLS` constant. `src/lib/composio/sessions.ts` imports
and uses that constant rather than a hand-typed string, so a future SDK
change to the literal can't silently break this again. The same read
resolved both "cannot verify here" items above: `session.mcp.headers` is
confirmed `Record<string,string> | undefined` by
`ToolRouterMCPServerConfigSchema`, and `composio.tools.getRawComposioTools({
toolkits: [slug] })` was already correct from PRP 01 — unchanged, just
confirmed against the real `Sessions`/`ToolRouterSession` source this time
instead of the SDK's own doc examples. Also confirmed directly in source
(`ToolRouterSession.ts`): `session.update()` mutates only `configVersion`,
`preload`, and `warnings` — never `mcp` — so reading `session.mcp` off the
*same* object returned by `sessions.use(id, { mcp: true })`, after awaiting
`.update()` on it, is exactly the "no re-mint" design this PRP called for.

**Migration file-list correction.** This PRP's own "Files to create /
modify" table says the migration adds `definition_version`, `session_id`,
and the mcp_url/mcp_headers envelope columns. They already exist —
PRP 01's migration added them up front (that file's own comments say so:
"Composio tool router session id (sessions.create()'s return — PRP 04)").
`20260812020000_composio_activation.sql` only adds the
`activate_composio_connection()` function itself.

**Missing fields in the PRP's own quoted body shape.** The literal line
`{ allowedTools: string[], agentIds: string[], mutatingAcknowledged: boolean
}` omits two fields this same PRP's numbered steps and verification plan
both require: `definitionVersion` (optimistic concurrency —
`definition_conflict` is not reachable without it) and
`memberExposureAcknowledged` (mirroring `activate_daemon_custom_action`'s
`member_exposure_ack_required` verbatim, this PRP's own explicit
instruction). Both were added to the route's body schema; the modal holds
`definitionVersion` in the `SafeComposioConnection` it already fetched and
resends it unchanged.

**Agent-grant semantics: full replace, not append-only.** Custom actions'
own activation function only ever adds ids to `custom_action_ids`, never
removes them on a later activation call. `activate_composio_connection`
deliberately does not copy that: this modal is the *one* place a
connection's grants are managed (there is no separate agent-editor path that
also writes `composio_connection_ids`, unlike `custom_action_ids`, which an
agent's own edit form can also set directly), so deselecting an agent and
saving must actually revoke it — an append-only array would let an unchecked
box silently leave the grant in place. The RPC removes the slug from every
agent no longer selected, then adds it to every agent that is.

**Resolved ambiguity: "persist it immediately on open" is about the action
toggles, not activation.** A literal reading — mint a session and activate
purely because the modal was opened, with no agent grant yet chosen — is
impossible without also silently choosing an agent for the customer, which
nothing in the epic's fixed decisions supports (decision 5 governs actions;
decision 6 requires grants to always be explicit, and explicitly rejects
implicit inheritance) and which would turn a page-open into an unconfirmed
external Composio call. Implemented instead: `GET
/api/composio/connections/[slug]` computes the curated default action list
server-side and returns it pre-filled for a never-configured connection,
*without persisting anything* — the modal opens with the toggles already
correct (decision 5's "no extra step" bar) and the agent picker empty
(decision 6's "always explicit" bar), and one deliberate Save is what
actually mints the session, encrypts, and activates. `docs/CAPABILITIES.md`
records this same reasoning for anyone reading the product doc instead of
this PRP.

**No agent-not-found check in the RPC.** The ground truth names four things
to mirror from `activate_daemon_custom_action` — the row lock,
`definition_conflict`, `no_effective_grant`, and
`member_exposure_ack_required` — and that (simpler, non-bundle) function has
no `agent_not_found` check either. `activate_composio_connection` matches it
exactly rather than importing the bundle function's stricter
`agent_not_found` behavior, which was never asked for here.
