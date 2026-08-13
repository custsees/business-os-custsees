/**
 * Every value here is compiled-in, never accepted from a request body — this
 * is the actual SSRF boundary dapta-mcp-integration PRP 02 requires ("do not
 * accept endpoint, server name, provider id, or header name from the
 * browser. Only the key is input."). No `server-only` marker: these are
 * plain string constants safe to import from client code too (e.g. the
 * docs-link button), unlike anything that touches the key itself.
 */

export const DAPTA_PROVIDER_ID = 'dapta'
export const DAPTA_SERVER_NAME = 'dapta'
/** Decision 4: one Dapta workspace per installation — the connection's provider_connection_key is always this literal, never derived from anything the owner submits. */
export const DAPTA_PROVIDER_CONNECTION_KEY = 'workspace'
export const DAPTA_MCP_ENDPOINT = 'https://mcp.dapta.ai/mcp'
export const DAPTA_API_KEY_HEADER = 'x-api-key'
/** What Dapta's own MCP server reports as its `serverInfo.name` — verified 2026-08-13, see the epic README's "Dapta contract verified" section. */
export const DAPTA_EXPECTED_SERVER_NAME = 'Dapta'
export const DAPTA_MINT_KEY_DOCS_URL = 'https://docs.dapta.ai/dapta-mcp/setup/mint-your-api-key'
