import { beforeEach, describe, expect, it, vi } from 'vitest'
import { encryptConnectionSecret } from './crypto'
const mocks = vi.hoisted(() => ({
  getStoredAction: vi.fn(),
  finalizeActionRun: vi.fn(),
  authorizeCustomActionInvocation: vi.fn(),
  safeOutboundFetch: vi.fn(),
}))

vi.mock('./repository', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./repository')>()
  return { ...actual, getStoredAction: mocks.getStoredAction, finalizeActionRun: mocks.finalizeActionRun }
})
vi.mock('./authorization', () => ({ authorizeCustomActionInvocation: mocks.authorizeCustomActionInvocation }))
vi.mock('./safe-fetch', () => ({ safeOutboundFetch: mocks.safeOutboundFetch }))

import { executeCustomAction, isSuccessfulActionHttpStatus, prepareActionRequest, validateActionArgs } from './execute'
import type { StoredCustomAction } from './repository'

const key = Buffer.alloc(32, 4).toString('base64')

function action(overrides: Partial<StoredCustomAction> = {}): StoredCustomAction {
  const envelope = encryptConnectionSecret('https://api.example.test/action', key)
  return {
    id: 'send_update', name: 'Send update', description: 'Send one update.', provider: 'generic', method: 'POST',
    endpoint_ciphertext: envelope.ciphertext, endpoint_iv: envelope.iv, endpoint_tag: envelope.tag, secret_key_version: envelope.keyVersion,
    endpoint_host: 'api.example.test', connection_revoked_at: null,
    request_template: { message: '{{message}}', count: '{{count}}' }, query_template: { dry_run: '{{dry_run}}' },
    input_params: [
      { name: 'message', label: 'Message', description: 'Body', type: 'text', required: true },
      { name: 'count', label: 'Count', description: 'Count', type: 'number', required: true },
      { name: 'dry_run', label: 'Dry run', description: 'Dry run', type: 'boolean', required: false },
    ],
    is_active: true, activated_at: null, definition_version: 1, last_tested_version: 1, last_tested_at: null, last_test_ok: true,
    last_test_message: null, last_used_at: null, last_use_ok: null, origin_job_id: null, generated_skill_id: null, generated_cron_id: null,
    ...overrides,
  }
}

function executionDb(options: { rateCount?: number; duplicate?: boolean } = {}) {
  const updates: unknown[] = []
  const runsInserted: unknown[] = []
  const rateQuery = {
    eq: () => rateQuery,
    gte: () => rateQuery,
    in: async () => ({ count: options.rateCount ?? 0, error: null }),
  }
  const noopUpdate = (value: unknown) => {
    updates.push(value)
    return { eq: () => ({ eq: () => ({}) }) }
  }
  return {
    updates,
    runsInserted,
    from(table: string) {
      if (table === 'daemon_custom_action_runs') return {
        select: () => rateQuery,
        insert: async (value: unknown) => {
          runsInserted.push(value)
          return options.duplicate ? { error: { message: 'duplicate invocation id' } } : { error: null }
        },
        update: noopUpdate,
      }
      if (table === 'daemon_custom_actions') return { update: noopUpdate }
      throw new Error(`unexpected table ${table}`)
    },
  }
}

describe('Connected Action execution preparation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.CUSTOM_ACTIONS_ENCRYPTION_KEY = key
    mocks.getStoredAction.mockResolvedValue(action())
    mocks.authorizeCustomActionInvocation.mockResolvedValue(null)
    mocks.safeOutboundFetch.mockResolvedValue({ status: 202, text: 'accepted' })
  })
  it('revalidates only declared primitive arguments', () => {
    const params = action().input_params
    expect(validateActionArgs(params, { message: 'Hello', count: 2, dry_run: true })).toEqual({ message: 'Hello', count: 2, dry_run: true })
    expect(() => validateActionArgs(params, { message: 'Hello', count: '2' })).toThrow('invalid_args')
    expect(() => validateActionArgs(params, { message: 'Hello', count: 2, extra: 'no' })).toThrow('invalid_args')
  })

  it('uses the encrypted fixed endpoint and renders body/query exactly once', () => {
    const prior = process.env.CUSTOM_ACTIONS_ENCRYPTION_KEY
    process.env.CUSTOM_ACTIONS_ENCRYPTION_KEY = key
    try {
      const request = prepareActionRequest(action(), { message: 'Hello', count: 2, dry_run: true })
      expect(request.endpoint).toBe('https://api.example.test/action?dry_run=true')
      expect(request.body).toBe('{"message":"Hello","count":2}')
      expect(request.method).toBe('POST')
    } finally {
      process.env.CUSTOM_ACTIONS_ENCRYPTION_KEY = prior
    }
  })

  it('allows an inactive setup test but never a revoked or unavailable connection', () => {
    const prior = process.env.CUSTOM_ACTIONS_ENCRYPTION_KEY
    process.env.CUSTOM_ACTIONS_ENCRYPTION_KEY = key
    try {
      const args = { message: 'Hello', count: 2, dry_run: true }
      expect(() => prepareActionRequest(action({ is_active: false }), args)).toThrow('action_inactive')
      expect(() => prepareActionRequest(action({ is_active: false }), args, { allowInactive: true })).not.toThrow()
      expect(() => prepareActionRequest(action({ connection_revoked_at: '2026-08-10T00:00:00.000Z' }), args)).toThrow('connection_revoked')
      expect(() => prepareActionRequest(action({ endpoint_ciphertext: null }), args)).toThrow('connection_unavailable')
    } finally {
      process.env.CUSTOM_ACTIONS_ENCRYPTION_KEY = prior
    }
  })

  it('treats only provider 2xx responses as a successful Action use', () => {
    expect(isSuccessfulActionHttpStatus(200)).toBe(true)
    expect(isSuccessfulActionHttpStatus(299)).toBe(true)
    expect(isSuccessfulActionHttpStatus(300)).toBe(false)
    expect(isSuccessfulActionHttpStatus(400)).toBe(false)
    expect(isSuccessfulActionHttpStatus(500)).toBe(false)
  })

  it('claims an invocation once, revalidates declared args, and persists metadata-only success', async () => {
    const db = executionDb()
    const result = await executeCustomAction(db, {
      actionId: 'send_update', args: { message: 'Hello', count: 2, dry_run: true }, agentId: 'operator',
      invocationId: '2e9b9d1e-40d4-43f7-8077-bbc1a3ae7b65', source: 'agent', actor: { kind: 'user', userId: '2e9b9d1e-40d4-43f7-8077-bbc1a3ae7b65' },
    })
    expect(result).toMatchObject({ ok: true, httpStatus: 202, untrustedExternalContent: true })
    expect(db.runsInserted).toEqual([expect.objectContaining({ action_id: 'send_update', source: 'agent', agent_id: 'operator', actor_kind: 'user' })])
    expect(mocks.safeOutboundFetch).toHaveBeenCalledWith('https://api.example.test/action?dry_run=true', '{"message":"Hello","count":2}', { method: 'POST' })
    expect(mocks.finalizeActionRun).toHaveBeenCalledWith(expect.anything(), expect.any(String), expect.objectContaining({ ok: true, httpStatus: 202 }))
    expect(JSON.stringify(db.runsInserted)).not.toMatch(/Hello|message|endpoint|template|secret/i)
  })

  it('fails before an outbound call for a stale/invalid caller, invalid actor/source, rate limit, or duplicate claim', async () => {
    const input = {
      actionId: 'send_update', args: { message: 'Hello', count: 2 }, agentId: 'operator',
      invocationId: '2e9b9d1e-40d4-43f7-8077-bbc1a3ae7b65', source: 'agent' as const, actor: { kind: 'user' as const, userId: '2e9b9d1e-40d4-43f7-8077-bbc1a3ae7b65' },
    }
    await expect(executeCustomAction(executionDb(), { ...input, args: { ...input.args, unknown: 'no' } })).resolves.toMatchObject({ ok: false, error: 'invalid_args' })
    await expect(executeCustomAction(executionDb(), { ...input, actor: { kind: 'system', reason: 'cron' } })).resolves.toMatchObject({ ok: false, error: 'invalid_actor' })
    await expect(executeCustomAction(executionDb({ rateCount: 30 }), input)).resolves.toMatchObject({ ok: false, error: 'action_rate_limited' })
    await expect(executeCustomAction(executionDb({ duplicate: true }), input)).resolves.toMatchObject({ ok: false, error: 'duplicate_suppressed' })
    expect(mocks.safeOutboundFetch).not.toHaveBeenCalled()
  })
})
