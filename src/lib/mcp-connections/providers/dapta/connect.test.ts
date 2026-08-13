import { describe, expect, it } from 'vitest'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js'
import { DaptaConnectError, validateDaptaKey } from './connect'

/**
 * Reproduces Dapta's real, verified contract (epic README "Dapta contract
 * verified on 2026-08-13"): initialize + tools/list succeed unconditionally,
 * and a missing/invalid key surfaces as HTTP-200-equivalent success with the
 * real failure embedded as JSON text in the tool result — not a thrown
 * protocol error. Built on the SDK's own InMemoryTransport (its documented
 * unit-testing pattern), so this exercises the real Client class and the
 * real SDK wire types, just without real network I/O — not a hand-rolled
 * mock of the wire protocol.
 */
type ListAgentsBehavior = 'success' | 'embedded_error' | 'is_error_flag'

function startMockDaptaServer(opts: { serverName?: string; behavior: ListAgentsBehavior }): Transport {
  const server = new Server(
    { name: opts.serverName ?? 'Dapta', version: '3.4.6' },
    { capabilities: { tools: {} } },
  )

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [{ name: 'list_agents', description: 'List agents', inputSchema: { type: 'object', properties: {} } }],
  }))

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    if (request.params.name !== 'list_agents') {
      return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: 'unknown_tool' }) }] }
    }
    if (opts.behavior === 'success') {
      return { isError: false, content: [{ type: 'text', text: JSON.stringify({ agents: [] }) }] }
    }
    if (opts.behavior === 'is_error_flag') {
      return { isError: true, content: [{ type: 'text', text: 'internal error' }] }
    }
    // The actual documented Dapta shape: HTTP/MCP-level success, real
    // failure embedded as JSON text.
    return { isError: false, content: [{ type: 'text', text: JSON.stringify({ error: 'Invalid or revoked API key' }) }] }
  })

  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  void server.connect(serverTransport)
  return clientTransport
}

describe('validateDaptaKey', () => {
  it('resolves with server metadata for a genuinely valid key', async () => {
    const result = await validateDaptaKey('irrelevant-in-memory', () => startMockDaptaServer({ behavior: 'success' }))
    expect(result.serverVersion).toBe('3.4.6')
  })

  it('rejects a key whose workspace-read response embeds a JSON error, even though initialize and tools/list both succeeded', async () => {
    await expect(
      validateDaptaKey('bad-key', () => startMockDaptaServer({ behavior: 'embedded_error' })),
    ).rejects.toMatchObject({ code: 'invalid_key' } satisfies Partial<DaptaConnectError>)
  })

  it('rejects a key whose workspace-read response sets isError: true directly', async () => {
    await expect(
      validateDaptaKey('bad-key', () => startMockDaptaServer({ behavior: 'is_error_flag' })),
    ).rejects.toMatchObject({ code: 'invalid_key' })
  })

  it('rejects a server reporting the wrong name as a protocol mismatch, never as a valid connection', async () => {
    await expect(
      validateDaptaKey('any-key', () => startMockDaptaServer({ serverName: 'NotDapta', behavior: 'success' })),
    ).rejects.toMatchObject({ code: 'protocol_mismatch' })
  })

  it('never persists or resolves successfully from initialize + tools/list alone — the workspace read must also succeed', async () => {
    // embedded_error proves this directly: initialize (server name check)
    // and tools/list both complete without error in this scenario, and the
    // function still rejects because only the workspace-scoped read is the
    // real credential test.
    let threw = false
    try {
      await validateDaptaKey('bad-key', () => startMockDaptaServer({ behavior: 'embedded_error' }))
    } catch (err) {
      threw = true
      expect(err).toBeInstanceOf(DaptaConnectError)
    }
    expect(threw).toBe(true)
  })

  it('closes the transport whether validation succeeds or fails', async () => {
    let closed = false
    const wrap = (transport: Transport): Transport => {
      const originalClose = transport.close.bind(transport)
      transport.close = async () => { closed = true; await originalClose() }
      return transport
    }

    await validateDaptaKey('ok', () => wrap(startMockDaptaServer({ behavior: 'success' })))
    expect(closed).toBe(true)

    closed = false
    await expect(
      validateDaptaKey('bad', () => wrap(startMockDaptaServer({ behavior: 'embedded_error' }))),
    ).rejects.toThrow()
    expect(closed).toBe(true)
  })

  it('never logs or throws the raw api key anywhere in an error path', async () => {
    const sentinel = 'sentinel-secret-do-not-leak-93f7a2'
    try {
      await validateDaptaKey(sentinel, () => startMockDaptaServer({ behavior: 'embedded_error' }))
    } catch (err) {
      const serialized = err instanceof Error ? `${err.message}\n${err.stack ?? ''}` : String(err)
      expect(serialized).not.toContain(sentinel)
    }
  })
})
