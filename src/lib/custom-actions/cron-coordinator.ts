import { forwardToDaemon } from '@/lib/daemon-proxy'

export interface ActionSchedulePlan {
  label: string
  schedule: string
  prompt: string
  agentId: string
  mode?: 'business' | 'family'
  category?: string
  telegram?: boolean
  enable?: boolean
}

export interface ScheduleStageResult {
  status: 'not_requested' | 'completed' | 'failed' | 'pending'
  id?: string
  error?: string
}

export function generatedActionCronId(actionId: string): string {
  return `action-${actionId}`
}

export type DaemonScheduleMutation = (path: string, init: { method: 'POST' | 'PUT'; body?: unknown }) => Promise<{ ok: boolean; body: { error?: string } | null }>

const daemonResult: DaemonScheduleMutation = async (path, init) => {
  const response = await forwardToDaemon(path, init)
  const body = await response.json().catch(() => null) as { error?: string } | null
  return { ok: response.ok, body }
}

/**
 * Scheduler state lives in the daemon's crons.json. We always write a bundle
 * schedule disabled first; a retry updates the deterministic id instead of
 * creating another recurring external effect.
 */
export async function prepareActionSchedule(actionId: string, plan: ActionSchedulePlan | undefined, mutate: DaemonScheduleMutation = daemonResult): Promise<ScheduleStageResult> {
  if (!plan) return { status: 'not_requested' }
  const id = generatedActionCronId(actionId)
  const job = { id, label: plan.label, schedule: plan.schedule, prompt: plan.prompt, agentId: plan.agentId, enabled: false, ...(plan.mode ? { mode: plan.mode } : {}), ...(plan.category ? { category: plan.category } : {}), ...(plan.telegram !== undefined ? { telegram: plan.telegram } : {}) }
  const create = await mutate('/schedule', { method: 'POST', body: job })
  if (create.ok) return { status: 'completed', id }
  if (create.body?.error?.includes('ya existe')) {
    const update = await mutate(`/schedule/${encodeURIComponent(id)}`, { method: 'PUT', body: job })
    return update.ok ? { status: 'completed', id } : { status: 'failed', id, error: 'schedule_prepare_failed' }
  }
  return { status: 'failed', id, error: 'schedule_prepare_failed' }
}

export async function enablePreparedActionSchedule(actionId: string): Promise<ScheduleStageResult> {
  const id = generatedActionCronId(actionId)
  const result = await daemonResult(`/schedule/${encodeURIComponent(id)}`, { method: 'PUT', body: { enabled: true } })
  return result.ok ? { status: 'completed', id } : { status: 'failed', id, error: 'schedule_enable_failed' }
}

export async function pausePreparedActionSchedule(cronId: string | null): Promise<ScheduleStageResult> {
  if (!cronId) return { status: 'not_requested' }
  const result = await daemonResult(`/schedule/${encodeURIComponent(cronId)}/pause`, { method: 'POST' })
  return result.ok ? { status: 'completed', id: cronId } : { status: 'pending', id: cronId, error: 'schedule_pause_pending' }
}
