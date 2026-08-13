import { readFileSync } from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ forwardToDaemon: vi.fn(), createServiceClient: vi.fn() }))
vi.mock('@/lib/daemon-proxy', () => ({ forwardToDaemon: mocks.forwardToDaemon }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: mocks.createServiceClient }))

import { fetchToolAllowlist, unknownCustomActions, unknownFleetToolIds } from './agent-fleet-validation'

describe('Agent and Skill Connected Action validation', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.createServiceClient.mockReturnValue({ from: () => ({ select: () => ({ eq: () => ({ is: async () => ({ data: [{ id: 'send_update' }], error: null }) }) }) }) })
  })

  it('keeps active app-owned Actions valid when the daemon is offline, while rejecting unknown static tools', async () => {
    mocks.forwardToDaemon.mockRejectedValue(new Error('offline'))
    await expect(fetchToolAllowlist()).resolves.toBeNull()
    await expect(unknownCustomActions(['send_update', 'missing_action'])).resolves.toEqual(['missing_action'])
    await expect(unknownFleetToolIds(['send_update', 'create_task', 'missing_action'])).resolves.toEqual(['create_task', 'missing_action'])
  })

  it('fails closed for proposed Action grants when Supabase cannot confirm their current active state', async () => {
    mocks.createServiceClient.mockReturnValue({ from: () => ({ select: () => ({ eq: () => ({ is: async () => ({ data: null, error: { message: 'database unavailable' } }) }) }) }) })
    await expect(unknownCustomActions(['send_update'])).resolves.toEqual(['send_update'])
  })

  it('uses the daemon allowlist only for static tools and never grants an undeclared Action through it', async () => {
    mocks.forwardToDaemon.mockResolvedValue(new Response(JSON.stringify({ capabilities: { tools: ['create_task'] } }), { status: 200 }))
    await expect(unknownFleetToolIds(['send_update', 'create_task', 'missing_action'])).resolves.toEqual(['missing_action'])
  })
})

// `.select(` completeness against `agent_fleet_config` (mcp-app-connections
// PRP 05's own ground truth, column renamed by dapta-mcp-integration PRP 01):
// daemon/README.md documents this exact bug shipping twice already — a new
// nullable per-agent grant column added to the table but omitted from a
// `.select(` that's supposed to carry the full row, so the daemon never
// learns the grant exists. Every full-row read that already carries
// `custom_action_ids` must carry `mcp_connection_ids` alongside it — the two
// are the same *kind* of column (a nullable grant array with no backfill)
// and always belong together. Reads real source files rather than mocking,
// the same pattern activation-rpc.test.ts uses for a migration file.
describe('agent_fleet_config full-row reads stay complete as grant columns are added', () => {
  const files = [
    'src/lib/agent-fleet-seed.ts',
    'src/app/api/openclaw/agents-config/route.ts',
    'src/app/api/settings/agents/route.ts',
  ]

  it('never selects/returns custom_action_ids without mcp_connection_ids alongside it', () => {
    for (const file of files) {
      const source = readFileSync(path.resolve(process.cwd(), file), 'utf8')
      const selectCalls = [...source.matchAll(/\.select\('([^']*custom_action_ids[^']*)'\)/g)]
      for (const [, columns] of selectCalls) {
        expect(columns, `${file}: .select(...) carries custom_action_ids but not mcp_connection_ids`).toContain('mcp_connection_ids')
      }
      if (source.includes('custom_action_ids:') && source.includes('row.custom_action_ids')) {
        expect(source, `${file}: maps custom_action_ids but not mcp_connection_ids`).toMatch(/mcp_connection_ids|mcpConnectionIds/)
      }
    }
  })
})
