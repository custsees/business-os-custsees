import test from 'node:test'
import assert from 'node:assert/strict'
import { remoteServersForAgent, remoteToolIndex, requiresApproval } from '../src/agent/remote-mcp.js'
import type { RemoteMcpConnection } from '../src/agent/mcp-connections.js'
import { config } from '../src/config.js'

const gmailConnection: RemoteMcpConnection = {
  slug: 'gmail',
  provider: 'composio',
  serverName: 'gmail',
  displayName: 'Gmail',
  mcpUrl: 'https://mcp.composio.dev/session/abc',
  mcpHeaders: { 'x-api-key': 'test-key' },
  allowedTools: ['GMAIL_LIST_DRAFTS', 'GMAIL_SEND_EMAIL'],
  toolPolicyMap: { GMAIL_LIST_DRAFTS: 'safe_read', GMAIL_SEND_EMAIL: 'direct_effect' },
  definitionVersion: 1,
  timeoutMs: 30_000,
}
const daptaConnection: RemoteMcpConnection = {
  slug: 'dapta',
  provider: 'dapta',
  serverName: 'dapta',
  displayName: 'Dapta',
  mcpUrl: 'https://mcp.dapta.ai/mcp',
  mcpHeaders: { 'x-api-key': 'workspace-key' },
  allowedTools: ['list_agents', 'preview_update_voice_agent', 'commit_update_voice_agent', 'create_voice_agent', 'get_flow_webhook_url'],
  toolPolicyMap: {
    list_agents: 'safe_read',
    preview_update_voice_agent: 'preview',
    commit_update_voice_agent: 'commit',
    create_voice_agent: 'direct_effect',
    get_flow_webhook_url: 'restricted',
  },
  definitionVersion: 1,
  timeoutMs: 60_000,
}
const connections = new Map([['gmail', gmailConnection], ['dapta', daptaConnection]])

test('remoteServersForAgent returns nothing for an ungranted agent, even one with an unrestricted internal tool scope', () => {
  assert.deepEqual(remoteServersForAgent({ effectiveMcpConnectionIds: [] }, connections), {})
})

test('remoteServersForAgent builds one http server per granted connection, url/headers verbatim, every tool always_ask', () => {
  const servers = remoteServersForAgent({ effectiveMcpConnectionIds: ['gmail'] }, connections)
  assert.deepEqual(Object.keys(servers), ['gmail'])
  assert.equal(servers.gmail.type, 'http')
  assert.equal(servers.gmail.url, gmailConnection.mcpUrl)
  assert.deepEqual(servers.gmail.headers, gmailConnection.mcpHeaders)
  assert.deepEqual(servers.gmail.tools, [
    { name: 'GMAIL_LIST_DRAFTS', permission_policy: 'always_ask' },
    { name: 'GMAIL_SEND_EMAIL', permission_policy: 'always_ask' },
  ])
  assert.ok(servers.gmail.timeout && servers.gmail.timeout > 0 && servers.gmail.timeout < 600_000, 'debe tener un timeout acotado, muy por debajo de AGENT_TIMEOUT_MS')
})

test('remoteServersForAgent uses the connection\'s own provider-configured timeout, not a flat constant', () => {
  const servers = remoteServersForAgent({ effectiveMcpConnectionIds: ['gmail', 'dapta'] }, connections)
  assert.equal(servers.gmail.timeout, 30_000)
  assert.equal(servers.dapta.timeout, 60_000, 'Dapta declares a longer per-tool-call ceiling than Composio (research/Flow ops can legitimately take longer)')
})

test('remoteServersForAgent caps a connection timeout well below AGENT_TIMEOUT_MS, whatever the provider declares', () => {
  const hugeTimeoutConnection: RemoteMcpConnection = { ...daptaConnection, slug: 'huge', serverName: 'huge', timeoutMs: 10_000_000 }
  const servers = remoteServersForAgent({ effectiveMcpConnectionIds: ['huge'] }, new Map([['huge', hugeTimeoutConnection]]))
  assert.ok(servers.huge.timeout < config.AGENT_TIMEOUT_MS, 'a runaway provider-declared timeout must never approach the turn timeout')
})

test('remoteServersForAgent falls back to a sane default when a cached connection carries no timeoutMs (pre-PRP-04 payload)', () => {
  const { timeoutMs: _drop, ...withoutTimeout } = gmailConnection
  const servers = remoteServersForAgent({ effectiveMcpConnectionIds: ['gmail'] }, new Map([['gmail', withoutTimeout as RemoteMcpConnection]]))
  assert.equal(servers.gmail.timeout, 30_000)
})

test('remoteServersForAgent never mounts a restricted tool, even if malicious/corrupted persisted data placed it in allowedTools', () => {
  const tampered: RemoteMcpConnection = {
    ...daptaConnection,
    allowedTools: [...daptaConnection.allowedTools, 'get_flow_webhook_url'],
  }
  const servers = remoteServersForAgent({ effectiveMcpConnectionIds: ['dapta'] }, new Map([['dapta', tampered]]))
  assert.ok(!servers.dapta.tools.some((t) => t.name === 'get_flow_webhook_url'), 'get_flow_webhook_url must never be mounted regardless of what allowedTools claims')
})

test('remoteServersForAgent silently drops a grant pointing at an unknown or no-longer-active connection', () => {
  const withStaleGrant = remoteServersForAgent({ effectiveMcpConnectionIds: ['gmail', 'revoked-slug'] }, connections)
  const withoutIt = remoteServersForAgent({ effectiveMcpConnectionIds: ['gmail'] }, connections)
  assert.deepEqual(withStaleGrant, withoutIt)
})

test('remoteToolIndex indexes every granted, non-restricted tool, keyed by the qualified tool name', () => {
  const index = remoteToolIndex({ effectiveMcpConnectionIds: ['gmail'] }, connections)
  assert.deepEqual([...index.keys()].sort(), ['mcp__gmail__GMAIL_LIST_DRAFTS', 'mcp__gmail__GMAIL_SEND_EMAIL'])
  assert.deepEqual(index.get('mcp__gmail__GMAIL_SEND_EMAIL'), {
    connectionId: 'gmail', provider: 'composio', serverName: 'gmail', displayName: 'Gmail', toolName: 'GMAIL_SEND_EMAIL', policy: 'direct_effect',
  })
  assert.deepEqual(index.get('mcp__gmail__GMAIL_LIST_DRAFTS'), {
    connectionId: 'gmail', provider: 'composio', serverName: 'gmail', displayName: 'Gmail', toolName: 'GMAIL_LIST_DRAFTS', policy: 'safe_read',
  })
})

test('remoteToolIndex indexes every Dapta tool policy except restricted', () => {
  const index = remoteToolIndex({ effectiveMcpConnectionIds: ['dapta'] }, connections)
  assert.deepEqual([...index.keys()].sort(), [
    'mcp__dapta__commit_update_voice_agent', 'mcp__dapta__create_voice_agent', 'mcp__dapta__list_agents', 'mcp__dapta__preview_update_voice_agent',
  ])
  assert.equal(index.get('mcp__dapta__commit_update_voice_agent')?.policy, 'commit')
  assert.equal(index.get('mcp__dapta__create_voice_agent')?.policy, 'direct_effect')
  assert.equal(index.get('mcp__dapta__list_agents')?.policy, 'safe_read')
  assert.equal(index.get('mcp__dapta__preview_update_voice_agent')?.policy, 'preview')
  assert.equal(index.has('mcp__dapta__get_flow_webhook_url'), false, 'restricted tools never reach the index — they are never in allowed_tools at all')
})

test('remoteToolIndex is empty for an ungranted agent', () => {
  assert.equal(remoteToolIndex({ effectiveMcpConnectionIds: [] }, connections).size, 0)
})

test('requiresApproval is true only for commit/direct_effect', () => {
  assert.equal(requiresApproval('commit'), true)
  assert.equal(requiresApproval('direct_effect'), true)
  assert.equal(requiresApproval('safe_read'), false)
  assert.equal(requiresApproval('sensitive_read'), false)
  assert.equal(requiresApproval('preview'), false)
})

test('a delegated turn never inherits the delegator\'s grants — remoteServersForAgent/remoteToolIndex are computed from the resolved TARGET agent only', () => {
  const delegator = { effectiveMcpConnectionIds: ['gmail', 'dapta'] }
  const target = { effectiveMcpConnectionIds: [] as string[] }
  assert.deepEqual(remoteServersForAgent(target, connections), {}, 'the target agent has no grants of its own — the delegator\'s are irrelevant')
  assert.equal(remoteToolIndex(target, connections).size, 0)
  // Sanity: the delegator itself really does have grants, proving this isn't
  // a trivially-empty-connections-map false negative.
  assert.notDeepEqual(remoteServersForAgent(delegator, connections), {})
})

test('two concurrent calls with independently-scoped agents never share mutable state', () => {
  const agentA = { effectiveMcpConnectionIds: ['gmail'] }
  const agentB = { effectiveMcpConnectionIds: ['dapta'] }
  const serversA = remoteServersForAgent(agentA, connections)
  const serversB = remoteServersForAgent(agentB, connections)
  assert.deepEqual(Object.keys(serversA), ['gmail'])
  assert.deepEqual(Object.keys(serversB), ['dapta'])
  // Mutating one turn's plain object must never leak into the other's.
  ;(serversA.gmail as { tools: unknown[] }).tools = []
  assert.notDeepEqual(serversA.gmail.tools, serversB.dapta.tools)
  const serversAAgain = remoteServersForAgent(agentA, connections)
  assert.notEqual(serversAAgain.gmail.tools.length, 0, 'a fresh call must rebuild from source, never reuse a mutated prior object')
})
