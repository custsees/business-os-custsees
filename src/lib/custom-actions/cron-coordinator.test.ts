import { describe, expect, it, vi } from 'vitest'
import { generatedActionCronId, prepareActionSchedule } from './cron-coordinator'

const plan = { label: 'Weekly update', schedule: '0 9 * * 1', prompt: 'Send the weekly update.', agentId: 'operator' }

describe('Connected Action schedule coordination', () => {
  it('prepares one deterministic disabled cron', async () => {
    const mutate = vi.fn().mockResolvedValue({ ok: true, body: null })
    await expect(prepareActionSchedule('send_update', plan, mutate)).resolves.toEqual({ status: 'completed', id: 'action-send_update' })
    expect(mutate).toHaveBeenCalledWith('/schedule', { method: 'POST', body: expect.objectContaining({ id: 'action-send_update', enabled: false }) })
  })

  it('reuses the deterministic cron after a duplicate response', async () => {
    const mutate = vi.fn().mockResolvedValueOnce({ ok: false, body: { error: 'job ya existe: action-send_update' } }).mockResolvedValueOnce({ ok: true, body: null })
    await expect(prepareActionSchedule('send_update', plan, mutate)).resolves.toEqual({ status: 'completed', id: 'action-send_update' })
    expect(mutate).toHaveBeenLastCalledWith('/schedule/action-send_update', { method: 'PUT', body: expect.objectContaining({ enabled: false }) })
  })

  it('never asks the scheduler to do work for an absent schedule', async () => {
    const mutate = vi.fn()
    await expect(prepareActionSchedule('send_update', undefined, mutate)).resolves.toEqual({ status: 'not_requested' })
    expect(mutate).not.toHaveBeenCalled()
    expect(generatedActionCronId('send_update')).toBe('action-send_update')
  })
})
