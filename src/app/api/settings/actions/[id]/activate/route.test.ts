import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

const mocks = vi.hoisted(() => ({
  isOwnerOrAdmin: vi.fn(),
  createServiceClient: vi.fn(),
  activateActionBundle: vi.fn(),
  getSafeAction: vi.fn(),
  forwardToDaemon: vi.fn(),
  unknownFleetToolIds: vi.fn(),
  prepareActionSchedule: vi.fn(),
  enablePreparedActionSchedule: vi.fn(),
}))

vi.mock('@/lib/role-auth', () => ({ isOwnerOrAdmin: mocks.isOwnerOrAdmin }))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: mocks.createServiceClient }))
vi.mock('@/lib/custom-actions/activation', () => ({ activateActionBundle: mocks.activateActionBundle }))
vi.mock('@/lib/custom-actions/repository', () => ({ getSafeAction: mocks.getSafeAction }))
vi.mock('@/lib/daemon-proxy', () => ({ forwardToDaemon: mocks.forwardToDaemon }))
vi.mock('@/lib/agent-fleet-validation', () => ({ unknownFleetToolIds: mocks.unknownFleetToolIds }))
vi.mock('@/lib/custom-actions/cron-coordinator', () => ({ prepareActionSchedule: mocks.prepareActionSchedule, enablePreparedActionSchedule: mocks.enablePreparedActionSchedule }))

import { POST } from './route'

const safeAction = { id: 'send_update', name: 'Send update', state: 'active', definitionVersion: 2 }

function activationRequest(overrides: Record<string, unknown> = {}) {
  return new NextRequest('http://app.test/api/settings/actions/send_update/activate', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      definitionVersion: 2, idempotencyKey: '2e9b9d1e-40d4-43f7-8077-bbc1a3ae7b65', directAgentIds: ['operator'], memberExposureAcknowledged: false,
      ...overrides,
    }),
  })
}

describe('POST /api/settings/actions/:id/activate', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.isOwnerOrAdmin.mockResolvedValue(true)
    mocks.createServiceClient.mockReturnValue({ from: vi.fn(() => ({ update: () => ({ eq: async () => ({ error: null }) }) })) })
    mocks.unknownFleetToolIds.mockResolvedValue([])
    mocks.prepareActionSchedule.mockResolvedValue({ status: 'not_requested' })
    mocks.activateActionBundle.mockResolvedValue({ actionId: 'send_update', active: true, skillId: 'action-send-update', agentIds: ['operator'], jobEvidenceLinked: true })
    mocks.getSafeAction.mockResolvedValue(safeAction)
    mocks.forwardToDaemon
      .mockResolvedValueOnce(NextResponse.json({ ok: true }))
      .mockResolvedValueOnce(NextResponse.json({ agents: [{ id: 'operator', effectiveCustomActionIds: ['send_update'] }] }))
  })

  it('accepts a reviewed generated-Skill bundle and verifies runtime availability before success', async () => {
    const request = new NextRequest('http://app.test/api/settings/actions/send_update/activate', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        definitionVersion: 2, idempotencyKey: '2e9b9d1e-40d4-43f7-8077-bbc1a3ae7b65', directAgentIds: [], memberExposureAcknowledged: false,
        generatedSkill: { id: 'action-send-update', name: 'Send update Skill', description: 'Approved delivery', category: 'ops', prompt: 'Use the reviewed Action.', staticToolIds: [], equipAgentIds: ['operator'] },
        originJobId: 'weekly-summary', originCatalog: 'business',
      }),
    })
    const response = await POST(request, { params: Promise.resolve({ id: 'send_update' }) })
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.status).toBe('active')
    expect(body.stages.databaseActivation.skillId).toBe('action-send-update')
    expect(mocks.activateActionBundle).toHaveBeenCalledWith(expect.anything(), 'send_update', expect.objectContaining({ directAgentIds: [], generatedSkill: expect.objectContaining({ equipAgentIds: ['operator'] }) }))
  })

  it('fails closed before schedule preparation when the generated Skill names an unknown static tool', async () => {
    mocks.unknownFleetToolIds.mockResolvedValue(['not_a_tool'])
    const request = new NextRequest('http://app.test/api/settings/actions/send_update/activate', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        definitionVersion: 2, idempotencyKey: '2e9b9d1e-40d4-43f7-8077-bbc1a3ae7b65', directAgentIds: [],
        generatedSkill: { id: 'action-send-update', name: 'Send update Skill', prompt: 'Use the reviewed Action.', staticToolIds: ['not_a_tool'], equipAgentIds: ['operator'] },
      }),
    })
    const response = await POST(request, { params: Promise.resolve({ id: 'send_update' }) })
    expect(response.status).toBe(400)
    expect(mocks.prepareActionSchedule).not.toHaveBeenCalled()
    expect(mocks.activateActionBundle).not.toHaveBeenCalled()
  })

  it('does not activate the database bundle when disabled-first schedule preparation fails', async () => {
    mocks.prepareActionSchedule.mockResolvedValue({ status: 'failed', id: 'action-send_update', error: 'schedule_prepare_failed' })
    const response = await POST(activationRequest({ schedule: { label: 'Weekly update', schedule: '0 9 * * 1', prompt: 'Send the approved update.', agentId: 'operator' } }), { params: Promise.resolve({ id: 'send_update' }) })
    expect(response.status).toBe(503)
    expect(await response.json()).toMatchObject({ status: 'not_activated', stages: { schedulePrepared: { status: 'failed' } } })
    expect(mocks.activateActionBundle).not.toHaveBeenCalled()
  })

  it('reports database success with reload pending and never enables a requested schedule before runtime verification', async () => {
    mocks.prepareActionSchedule.mockResolvedValue({ status: 'completed', id: 'action-send_update' })
    mocks.forwardToDaemon.mockReset().mockResolvedValue(null)
    const response = await POST(activationRequest({ schedule: { label: 'Weekly update', schedule: '0 9 * * 1', prompt: 'Send the approved update.', agentId: 'operator', enable: true } }), { params: Promise.resolve({ id: 'send_update' }) })
    const body = await response.json()
    expect(response.status, JSON.stringify(body)).toBe(207)
    expect(body).toMatchObject({ status: 'partially_activated', reloadPending: true, stages: { databaseActivation: { status: 'completed' }, runtimeReload: { status: 'pending' }, scheduleEnabled: { status: 'pending', id: 'action-send_update' } } })
    expect(mocks.enablePreparedActionSchedule).not.toHaveBeenCalled()
  })

  it('reports schedule-enable failure precisely after a verified database and runtime activation', async () => {
    mocks.prepareActionSchedule.mockResolvedValue({ status: 'completed', id: 'action-send_update' })
    mocks.enablePreparedActionSchedule.mockResolvedValue({ status: 'failed', id: 'action-send_update', error: 'schedule_enable_failed' })
    mocks.forwardToDaemon
      .mockResolvedValueOnce(NextResponse.json({ ok: true }))
      .mockResolvedValueOnce(NextResponse.json({ agents: [{ id: 'operator', effectiveCustomActionIds: ['send_update'] }] }))
    const response = await POST(activationRequest({ schedule: { label: 'Weekly update', schedule: '0 9 * * 1', prompt: 'Send the approved update.', agentId: 'operator', enable: true } }), { params: Promise.resolve({ id: 'send_update' }) })
    expect(response.status).toBe(207)
    expect(await response.json()).toMatchObject({ status: 'partially_activated', reloadPending: false, stages: { runtimeReload: { status: 'completed' }, scheduleEnabled: { status: 'failed', error: 'schedule_enable_failed' } } })
    expect(mocks.enablePreparedActionSchedule).toHaveBeenCalledWith('send_update')
  })
})
