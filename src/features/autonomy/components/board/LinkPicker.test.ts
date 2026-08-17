import React from 'react'
import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Job } from '../../data'
import type { DeckOverview } from '@/features/deck/types'
import { linkOnlyPatch } from '../../lib/link-payload'

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }))

import { LinkPicker } from './LinkPicker'

const job = { id: 'weekly-summary', name: 'Weekly summary', group: 'Operations', what_it_does: 'Send an update', blueprint_name: null, department: 'operations' } as Job
const noop = () => {}

function picker(overview: DeckOverview | null) {
  return renderToStaticMarkup(React.createElement(LinkPicker, { job, currentRef: null, onSelect: noop, onUnlink: noop, onCancel: noop, overview, loading: false }))
}

describe('LinkPicker Connected Actions', () => {
  it('keeps manual Tool/API evidence available while the daemon inventory is offline', () => {
    const html = picker({ generatedAt: '2026-08-10T00:00:00.000Z', daemonOffline: true, inventory: null, activity: [], streak: { current: 0, best: 0 }, sourceUsage: [] })
    expect(html).toContain('daemonOffline')
    expect(html).toContain('manual.title')
    expect(html).toContain('manual.submit')
  })

  it('shows active Actions as selectable evidence and retains inactive ones as disabled drift', () => {
    const html = picker({
      generatedAt: '2026-08-10T00:00:00.000Z', daemonOffline: true, activity: [], streak: { current: 0, best: 0 }, sourceUsage: [],
      inventory: {
        scannedAt: '2026-08-10T00:00:00.000Z', transcriptsAvailable: false, skills: [], agents: [], crons: [], sessions: [], toolUsage: [],
        customActions: [
          { id: 'send-update', name: 'Send update', description: '', provider: 'Slack', state: 'active', isActive: true, directAgentIds: [], usedBySkills: [], originJobId: null, generatedSkillId: null, generatedCronId: null, invocations: 0, lastUsedAt: null, lastUseOk: null },
          { id: 'old-update', name: 'Old update', description: '', provider: 'Slack', state: 'revoked', isActive: false, directAgentIds: [], usedBySkills: [], originJobId: null, generatedSkillId: null, generatedCronId: null, invocations: 0, lastUsedAt: null, lastUseOk: false },
        ],
      },
    })
    expect(html).toContain('Send update')
    expect(html).toContain('Old update')
    expect(html).toContain('disabled=""')
    expect(html).toContain('value="tool"')
    expect(html).toContain('value="api"')
  })

  it('keeps the friendly evidence label for member-safe storage without changing job status', () => {
    const payload = linkOnlyPatch({ kind: 'tool', ref: 'send-update', label: 'Send update' })
    expect(payload).toEqual({ link: { kind: 'tool', ref: 'send-update', label: 'Send update' } })
    expect(payload).not.toHaveProperty('status')
  })
})

describe('LinkPicker remote MCP tools (dapta-mcp-integration PRP 06)', () => {
  it('lists a granted, active MCP tool as selectable evidence', () => {
    const html = picker({
      generatedAt: '2026-08-10T00:00:00.000Z', daemonOffline: false, activity: [], streak: { current: 0, best: 0 }, sourceUsage: [],
      inventory: {
        scannedAt: '2026-08-10T00:00:00.000Z', transcriptsAvailable: true, skills: [], agents: [], crons: [], sessions: [], toolUsage: [], customActions: [],
        mcpConnections: [
          {
            id: 'dapta', provider: 'dapta', displayName: 'Dapta', state: 'active', packIds: ['guidance'],
            allowedTools: [{ qualifiedName: 'mcp__dapta__get_guidance', bareName: 'get_guidance', policy: 'safe_read', invocations: 3, lastUsedAt: null }],
            directAgentIds: [], usedBySkills: [], effectiveToolCountByAgentId: {},
          },
        ],
      },
    })
    expect(html).toContain('get_guidance')
    expect(html).toContain('kind.mcpTool')
  })
})
