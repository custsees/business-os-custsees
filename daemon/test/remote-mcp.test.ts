import test from 'node:test'
import assert from 'node:assert/strict'
import { remoteServersForAgent, remoteMutatingToolIndex } from '../src/agent/remote-mcp.js'
import type { RemoteComposioConnection } from '../src/agent/composio-connections.js'

const gmailConnection: RemoteComposioConnection = {
  slug: 'gmail',
  serverName: 'gmail',
  displayName: 'Gmail',
  mcpUrl: 'https://mcp.composio.dev/session/abc',
  mcpHeaders: { 'x-api-key': 'test-key' },
  allowedTools: ['GMAIL_LIST_DRAFTS', 'GMAIL_SEND_EMAIL'],
  mutatingTools: ['GMAIL_SEND_EMAIL'],
  definitionVersion: 1,
}
const connections = new Map([['gmail', gmailConnection]])

test('remoteServersForAgent returns nothing for an ungranted agent, even one with an unrestricted internal tool scope', () => {
  assert.deepEqual(remoteServersForAgent({ effectiveComposioConnectionIds: [] }, connections), {})
})

test('remoteServersForAgent builds one http server per granted connection, url/headers verbatim, tools as defence-in-depth policy', () => {
  const servers = remoteServersForAgent({ effectiveComposioConnectionIds: ['gmail'] }, connections)
  assert.deepEqual(Object.keys(servers), ['gmail'])
  assert.equal(servers.gmail.type, 'http')
  assert.equal(servers.gmail.url, gmailConnection.mcpUrl)
  assert.deepEqual(servers.gmail.headers, gmailConnection.mcpHeaders)
  assert.deepEqual(servers.gmail.tools, [
    { name: 'GMAIL_LIST_DRAFTS', permission_policy: 'always_allow' },
    { name: 'GMAIL_SEND_EMAIL', permission_policy: 'always_allow' },
  ])
  assert.ok(servers.gmail.timeout && servers.gmail.timeout > 0 && servers.gmail.timeout < 600_000, 'debe tener un timeout acotado, muy por debajo de AGENT_TIMEOUT_MS')
})

test('remoteServersForAgent silently drops a grant pointing at an unknown or no-longer-active connection', () => {
  const withStaleGrant = remoteServersForAgent({ effectiveComposioConnectionIds: ['gmail', 'revoked-slug'] }, connections)
  const withoutIt = remoteServersForAgent({ effectiveComposioConnectionIds: ['gmail'] }, connections)
  assert.deepEqual(withStaleGrant, withoutIt)
})

test('remoteMutatingToolIndex only indexes mutating tools of granted connections, keyed by the qualified tool name', () => {
  const index = remoteMutatingToolIndex({ effectiveComposioConnectionIds: ['gmail'] }, connections)
  assert.deepEqual([...index.keys()], ['mcp__gmail__GMAIL_SEND_EMAIL'])
  assert.deepEqual(index.get('mcp__gmail__GMAIL_SEND_EMAIL'), { serverName: 'gmail', displayName: 'Gmail', toolLabel: 'GMAIL_SEND_EMAIL' })
  assert.equal(index.has('mcp__gmail__GMAIL_LIST_DRAFTS'), false, 'una tool de solo lectura no debe requerir confirmación')
})

test('remoteMutatingToolIndex is empty for an ungranted agent', () => {
  assert.equal(remoteMutatingToolIndex({ effectiveComposioConnectionIds: [] }, connections).size, 0)
})
