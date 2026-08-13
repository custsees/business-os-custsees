// No `server-only` marker: this is exercised directly by connect.test.ts's
// in-memory mock server (the SDK's own documented unit-testing pattern) —
// same reasoning as src/lib/composio/state-token.ts's header comment. Only
// ever imported from API routes in practice, which are `server-only` in
// effect via `runtime = 'nodejs'`, so the marker would be belt-and-braces,
// not the only protection.
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js'
import { DAPTA_API_KEY_HEADER, DAPTA_MCP_ENDPOINT } from './constants'

export interface DaptaClientHandle {
  client: Client
  transport: Transport
  close: () => Promise<void>
}

function defaultTransport(apiKey: string): Transport {
  // Header goes through requestInit, exactly like any other fetch call —
  // never logged, never placed in the URL/query string.
  return new StreamableHTTPClientTransport(new URL(DAPTA_MCP_ENDPOINT), {
    requestInit: { headers: { [DAPTA_API_KEY_HEADER]: apiKey } },
  })
}

/**
 * Constructs the real Dapta MCP client and connects it (runs `initialize`).
 * `transportFactory` is an injection seam for tests only — an in-memory
 * linked transport pair connected to a mock `Server`, the SDK's own
 * documented testing pattern (`InMemoryTransport.createLinkedPair()`). No
 * route handler in this codebase ever calls this with anything but the
 * default, so a browser request can never steer where this connects — see
 * constants.ts's header for the actual SSRF boundary this seam does not
 * weaken. Never logs `apiKey` or any header.
 */
export async function openDaptaClient(
  apiKey: string,
  transportFactory: (apiKey: string) => Transport = defaultTransport,
): Promise<DaptaClientHandle> {
  const transport = transportFactory(apiKey)
  const client = new Client({ name: 'business-os', version: '1.0.0' })
  await client.connect(transport)
  return { client, transport, close: () => transport.close() }
}

export function readProtocolVersion(transport: Transport): string | null {
  const withVersion = transport as { protocolVersion?: unknown }
  return typeof withVersion.protocolVersion === 'string' ? withVersion.protocolVersion : null
}
