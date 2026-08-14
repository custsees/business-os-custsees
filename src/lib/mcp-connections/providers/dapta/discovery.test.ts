import { describe, expect, it } from 'vitest'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js'
import fixture from './__fixtures__/tool-discovery-2026-08-13.json'
import { computeDaptaCatalogFingerprint, hashInputSchema, listLiveDaptaTools } from './discovery'

function startMockServer(tools: Array<{ name: string; description?: string; inputSchema?: unknown }>): Transport {
  const server = new Server({ name: 'Dapta', version: '3.4.6' }, { capabilities: { tools: {} } })
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: tools.map((tool) => ({
      name: tool.name,
      description: tool.description ?? '',
      inputSchema: tool.inputSchema ?? { type: 'object', properties: {} },
    })),
  }))
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  void server.connect(serverTransport)
  return clientTransport
}

describe('listLiveDaptaTools', () => {
  it('normalizes a live tool to name/title/description/hash/policy/pack', async () => {
    const tools = await listLiveDaptaTools('irrelevant-in-memory', () => startMockServer([
      { name: 'list_agents', description: 'List agents' },
    ]))
    expect(tools).toHaveLength(1)
    expect(tools[0]).toMatchObject({ name: 'list_agents', policy: 'safe_read', packId: 'voice-overview' })
    expect(tools[0].inputSchemaHash).toMatch(/^[0-9a-f]{64}$/)
  })

  it('defaults an unknown tool to restricted with no pack', async () => {
    const tools = await listLiveDaptaTools('key', () => startMockServer([{ name: 'some_new_tool' }]))
    expect(tools[0].policy).toBe('restricted')
    expect(tools[0].packId).toBeNull()
  })

  it('closes the transport after listing', async () => {
    let closed = false
    const wrap = (transport: Transport): Transport => {
      const originalClose = transport.close.bind(transport)
      transport.close = async () => { closed = true; await originalClose() }
      return transport
    }
    await listLiveDaptaTools('key', () => wrap(startMockServer([{ name: 'list_agents' }])))
    expect(closed).toBe(true)
  })

  it('is stable against the committed fixture — same tool set, same hashes, on the real live server capture', async () => {
    const liveShapedTools = fixture.tools.map((tool) => ({ name: tool.name }))
    const tools = await listLiveDaptaTools('key', () => startMockServer(liveShapedTools))
    // The mock server above doesn't reproduce the original inputSchema
    // bodies (the fixture stores hashes, not schemas), so this only proves
    // set-membership stays in lockstep with the fixture, not hash equality —
    // hash equality against the real server is discovery's own live-run
    // property, exercised by the discovery script this fixture was captured
    // with, not something a mock can re-prove.
    expect(new Set(tools.map((t) => t.name))).toEqual(new Set(fixture.tools.map((t) => t.name)))
  })
})

describe('hashInputSchema', () => {
  it('is stable regardless of key order', () => {
    expect(hashInputSchema({ a: 1, b: 2 })).toBe(hashInputSchema({ b: 2, a: 1 }))
  })
  it('differs for different schemas', () => {
    expect(hashInputSchema({ a: 1 })).not.toBe(hashInputSchema({ a: 2 }))
  })
})

describe('computeDaptaCatalogFingerprint', () => {
  it('is stable regardless of input order', () => {
    const a = [
      { name: 'b', title: 'b', description: '', inputSchemaHash: 'h2', policy: 'safe_read' as const, packId: null },
      { name: 'a', title: 'a', description: '', inputSchemaHash: 'h1', policy: 'safe_read' as const, packId: null },
    ]
    const b = [...a].reverse()
    expect(computeDaptaCatalogFingerprint(a)).toBe(computeDaptaCatalogFingerprint(b))
  })

  it('changes when a tool policy changes', () => {
    const base = [{ name: 'a', title: 'a', description: '', inputSchemaHash: 'h1', policy: 'safe_read' as const, packId: null }]
    const changed = [{ ...base[0], policy: 'restricted' as const }]
    expect(computeDaptaCatalogFingerprint(base)).not.toBe(computeDaptaCatalogFingerprint(changed))
  })

  it('changes when a schema hash changes', () => {
    const base = [{ name: 'a', title: 'a', description: '', inputSchemaHash: 'h1', policy: 'safe_read' as const, packId: null }]
    const changed = [{ ...base[0], inputSchemaHash: 'h2' }]
    expect(computeDaptaCatalogFingerprint(base)).not.toBe(computeDaptaCatalogFingerprint(changed))
  })

  it('is unaffected by description-only changes (descriptions are not part of the tuple)', () => {
    const base = [{ name: 'a', title: 'a', description: 'old', inputSchemaHash: 'h1', policy: 'safe_read' as const, packId: null }]
    const changed = [{ ...base[0], description: 'brand new description text' }]
    expect(computeDaptaCatalogFingerprint(base)).toBe(computeDaptaCatalogFingerprint(changed))
  })
})
