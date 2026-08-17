# PRP 02: Dapta Direct-Key Connection

> **Epic:** Dapta MCP Integration (`dapta-mcp-integration`)
> **Status:** Implemented 2026-08-13. Full app test suite (365, +14 new),
> daemon suite (197, unaffected), typecheck, i18n lint, and build all pass.
> The new `revoke_mcp_connection` RPC is applied to and verified against the
> live installation directly (called with a nonexistent slug, confirmed it
> answers `connection_not_found`). The adapter's validation logic is verified
> against a real in-process mock MCP server (SDK `Server` +
> `InMemoryTransport`, not a hand-rolled protocol mock) reproducing Dapta's
> documented HTTP-200/`isError:false`/embedded-error contract. **Not
> verified: a real Dapta workspace key** — no key is available in this
> environment; that live proof remains PRP 05's blocking acceptance item per
> this PRP's own "Cannot verify here" section.
> **Dependencies:** PRP 01.
> **Branch:** `feat/dapta-mcp-connection`, off `main` after PRP 01 merges.

---

## Goal

Add Dapta as a curated direct MCP provider in the existing Capabilities MCP
catalog. An owner/admin can paste a Dapta workspace key, have Business OS
prove it reaches that workspace, store it encrypted, rotate it safely, or
remove it locally. No Dapta tool is granted to an agent yet; that is PRP 03.

## Dapta connection contract

- Fixed endpoint: `https://mcp.dapta.ai/mcp`.
- Header: `x-api-key: <workspace-key>`.
- One active key per Dapta workspace; owner-only mint/revoke; shown once.
- The key resolves the workspace. The UI and API never ask for a workspace id.
- `initialize` and `tools/list` are not sufficient validation because the live
  server currently answers both without a key.
- A valid-key test must call a cheap workspace-scoped read:
  `list_agents({ search_term: '', limit: 1 })`, discard the returned content,
  and retain only success/error metadata.
- Missing and invalid keys currently return HTTP 200 and MCP `isError: false`;
  the first text content contains JSON such as
  `{ "error": "Invalid or revoked API key" }`. Treat an embedded `error` as
  failure. Transport success is not credential success.

The missing-key text currently says `Missing Authorization: Bearer header`,
but Dapta's official Codex configuration explicitly uses `x-api-key`. Treat
that wording as an upstream implementation detail; do not silently switch the
adapter to a Bearer header without updated official documentation and a real-
key verification.

Use the official MCP client rather than a hand-rolled SSE parser. Add
`@modelcontextprotocol/sdk` as a pinned direct app dependency (it is currently
only transitive through the Claude Agent SDK). Use
`StreamableHTTPClientTransport` with the fixed URL and header.

## Provider adapter

Create `src/lib/mcp-connections/providers/dapta/`:

| File | Responsibility |
|---|---|
| `constants.ts` | Provider id, fixed endpoint, safe server name, docs links. |
| `client.ts` | Short-lived MCP client/transport construction; never logs headers. |
| `connect.ts` | Initialize, discover, workspace-read validation, normalized errors. |
| `types.ts` | Server-only discovery and safe connection metadata. |
| `index.ts` | `McpConnectionProvider` adapter registration. |

Provider id and connection id are both `dapta`; server name is `dapta`.
`provider_connection_key` is `workspace`. The generic uniqueness constraint
therefore enforces one Dapta connection per installation.

Do not accept endpoint, server name, provider id, or header name from the
browser. Only the key is input. This is both a UX decision and the SSRF
boundary.

## Connection lifecycle and API

Create owner/admin-only routes:

### `GET /api/mcp/providers/dapta/connection`

Returns a browser-safe Dapta card/detail model:

```ts
{
  configured: true,
  connection: null | {
    id: 'dapta',
    provider: 'dapta',
    state,
    isActive,
    endpointConfigured,
    enabledToolCount,
    grantedAgentCount,
    serverVersion,
    lastValidatedAt,
    lastErrorCode
  }
}
```

Never return the key, endpoint headers, ciphertext, IV/tag, or a recoverable
key hint.

### `POST /api/mcp/providers/dapta/connection`

Body: `{ apiKey: string }` with a strict length ceiling and whitespace trim.

1. Require owner/admin.
2. Construct the fixed MCP transport in memory.
3. Run `initialize`, `tools/list`, and `list_agents(limit: 1)`; parse the
   workspace probe's semantic result and reject embedded provider errors even
   when HTTP/MCP status says success.
4. Verify server name `Dapta`; accept version drift but record it.
5. Close the transport in `finally`.
6. Encrypt the fixed endpoint and `{ "x-api-key": key }` using the existing
   connection-secret envelope.
7. Upsert the generic row in `connected`, inactive state. Store only safe
   metadata: server version, protocol version, tool count, validation time.
8. Ensure the raw key is no longer retained in React state after submit.

If any validation fails, persist nothing new and leave an existing working
credential untouched. Normalize failures to `invalid_key`, `dapta_unavailable`,
`protocol_mismatch`, or `credential_unavailable`; never return upstream bodies.

### `PUT /api/mcp/providers/dapta/connection/credential`

Rotation follows test-before-swap:

1. validate the new key through the same three calls;
2. encrypt it;
3. atomically replace only the header envelope and safe discovery metadata;
4. increment `definition_version`;
5. reload the daemon;
6. retain the old credential if any step before the transaction fails.

The UI explains Dapta's actual rotation sequence: one active key means the
owner revokes the old key in Dapta, mints/copies the replacement, then pastes
it here. Business OS tests the replacement before swapping its local envelope,
but it cannot promise uninterrupted rollback—the old local envelope may point
to a key the owner already revoked in Dapta. Business OS does not attempt
Dapta-side key management.

### `DELETE /api/mcp/providers/dapta/connection`

This means **Remove from Business OS**:

- set `state = 'revoked'`, `is_active = false`;
- clear both encrypted endpoint/header envelopes;
- remove `dapta` from every agent's `mcp_connection_ids` in the same RPC;
- invalidate/reload the daemon;
- retain safe run-history rows later added by PRP 05 according to their FK
  policy;
- return copy that explicitly says the Dapta workspace key may remain active
  until revoked in Dapta.

## Catalog and UI

The provider-neutral catalog from PRP 01 always includes one Dapta card in
business and family modes. It is not conditional on `COMPOSIO_API_KEY`.

Refactor the tab's empty states:

- Composio unconfigured: Composio app cards/group can show its setup message.
- Dapta: always offers Connect unless already connected.
- One provider failing does not hide or error the other provider.

The Dapta connection modal is provider-specific and stays in-app on web and
desktop—there is no OAuth redirect. It includes:

- password-style key input with paste support and no reveal-by-default;
- link to Dapta's mint-key documentation in the system browser on desktop;
- one-active-key/shown-once explanation;
- validation progress (`Connecting`, `Checking workspace`, `Connected`);
- no workspace-id field;
- errors using opaque localized codes;
- focus trap, Escape behavior, and cleared state on close.

After a successful connection, open PRP 03's configuration modal only once
that PRP exists. In this PRP the card may show `Connected - configure tools`
with no active agent grants.

## Security requirements

- The raw key may exist only in the request body, provider client header, and
  encryption call stack.
- Do not place the key in a URL/query string, toast, analytics event, error,
  structured log, notification, provider metadata, or test fixture.
- Mark credential routes `runtime = 'nodejs'`.
- Apply an owner-scoped attempt rate limit to connection validation to prevent
  the endpoint becoming a key oracle or Dapta hammer.
- Bound connect/discovery/workspace-read calls with timeouts and always close
  the transport.
- Do not store the body returned by `list_agents`; success is the only fact
  needed.
- Add secret-shaped log tests using sentinel values.

## Files to create / modify

| Area | Files |
|---|---|
| Dependency | root `package.json` / lockfile (`@modelcontextprotocol/sdk`) |
| Provider | `src/lib/mcp-connections/providers/dapta/**`, provider registry |
| API | `src/app/api/mcp/providers/dapta/connection/**` |
| Catalog | generic catalog route/types/hook from PRP 01 |
| UI | Dapta card/modal and provider-aware `AppCatalogGrid`/`AppCard` dispatch |
| i18n | `src/messages/{en,es}.json` |
| Docs | `docs/CAPABILITIES.md`, `docs/MULTI-DEPLOYMENT.md`, `AGENTS.md` |

## Verification

Automated:

- Provider constants reject any endpoint/header supplied from request data.
- Adapter test with an in-process mock MCP server proves initialize +
  tools/list alone do not mark connected; workspace read is required.
- Adapter test reproduces Dapta's HTTP-200/`isError:false`/embedded-error shape
  and proves it returns `invalid_key` without persisting.
- Invalid-key, timeout, malformed response, wrong server name, and connection
  cleanup paths all close the transport and persist no credential.
- Rotation preserves the old local envelope when validation fails and never
  claims that externally revoked key is still usable.
- Delete clears envelopes and all grants atomically.
- Browser response serialization test proves no secret/envelope/provider-
  metadata fields are representable.
- Sentinel secret never appears in captured logs or errors.
- Existing Composio tests remain green.
- `npm run typecheck`, `npm test`, `npm run i18n:lint`, `npm run build`.

Manual:

- Invalid and valid Dapta keys through the real UI.
- Confirm the key input clears after success/error/close.
- Confirm Dapta remains usable with `COMPOSIO_API_KEY` unset.
- Confirm desktop opens external documentation with `openUrl` and keeps key
  entry inside the app.

## Cannot verify here

A valid Dapta key is required to prove that the documented `x-api-key` header
and `list_agents(limit: 1)` validation work against a real workspace. That
live proof is a blocking acceptance item in PRP 05, not permission to weaken
the test here.
