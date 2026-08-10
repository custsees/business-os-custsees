'use client'

import { FormEvent, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { CUSTOM_ACTION_RECIPES, type CustomActionRecipeId } from '../lib/recipes'
import { createClient } from '@/lib/supabase/client'
import type { SafeCustomActionDetail } from '../types'
import { clearConnectionDraft } from '../lib/setup-state'
import type { ActionSetupContext } from '../lib/setup-params'
import { actionOriginHref, buildActionContinuationDraft } from '../lib/continuations'
import { buildGeneratedActionSkill } from '../lib/generated-skill'
import { ActionReviewScreen } from './ActionReviewScreen'
import { DEFAULT_SCHEDULE_DRAFT, describeSchedule, scheduleExpression, type ScheduleDraft } from '@/features/cron/lib/schedule-builder'
import { useAskAgent } from '@/shared/hooks/useAskAgent'

export function ActionSetupFlow({ onDone, initialContext }: { onDone: () => void; initialContext?: ActionSetupContext }) {
  const t = useTranslations('capabilities.integrations.connectedActions')
  const router = useRouter()
  const askAgent = useAskAgent()
  const [name, setName] = useState(initialContext?.outcome ?? '')
  const [provider, setProvider] = useState<CustomActionRecipeId>(initialContext?.provider ?? 'slack')
  const [connectionUrl, setConnectionUrl] = useState('')
  const [action, setAction] = useState<SafeCustomActionDetail | null>(null)
  const [agents, setAgents] = useState<Array<{ id: string; visibleToRoles: string[] }>>([])
  const [selectedAgentIds, setSelectedAgentIds] = useState<string[]>(initialContext?.agentId ? [initialContext.agentId] : [])
  const [effectConfirmed, setEffectConfirmed] = useState(false)
  const [memberExposureAcknowledged, setMemberExposureAcknowledged] = useState(false)
  const [tested, setTested] = useState(false)
  const [prepareSchedule, setPrepareSchedule] = useState(initialContext?.scheduleIntent ?? false)
  const [scheduleDraft, setScheduleDraft] = useState<ScheduleDraft>(DEFAULT_SCHEDULE_DRAFT)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  const recipe = CUSTOM_ACTION_RECIPES.find((item) => item.id === provider)!

  useEffect(() => {
    if (!initialContext?.actionId || action) return
    void (async () => {
      setSaving(true)
      setError(false)
      try {
        const { data: { session } } = await createClient().auth.getSession()
        const response = await fetch(`/api/settings/actions/${initialContext.actionId}`, { headers: { authorization: `Bearer ${session?.access_token ?? ''}` } })
        const body = await response.json().catch(() => null)
        if (!response.ok || !body?.action) throw new Error('resume_action_not_found')
        setAction(body.action)
      } catch {
        setError(true)
      } finally {
        setSaving(false)
      }
    })()
  }, [action, initialContext?.actionId])

  useEffect(() => {
    if (!action) return
    void (async () => {
      const { data: { session } } = await createClient().auth.getSession()
      const response = await fetch('/api/settings/agents', { headers: { authorization: `Bearer ${session?.access_token ?? ''}` } })
      const body = await response.json().catch(() => null)
      if (response.ok) {
        const activeAgents = (body?.agents ?? []).filter((agent: { isActive?: boolean }) => agent.isActive).map((agent: { id: string; visibleToRoles?: string[] }) => ({ id: agent.id, visibleToRoles: agent.visibleToRoles ?? [] }))
        setAgents(activeAgents)
        setSelectedAgentIds((current) => current.filter((id) => activeAgents.some((agent: { id: string }) => agent.id === id)))
      }
    })()
  }, [action])

  function toggleAgent(id: string) {
    setSelectedAgentIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])
  }

  async function submit(event: FormEvent) {
    event.preventDefault(); setSaving(true); setError(false)
    try {
      const { data: { session } } = await createClient().auth.getSession()
      const response = await fetch('/api/settings/actions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${session?.access_token ?? ''}` }, body: JSON.stringify({ name, description: name, provider, method: recipe.method, connectionUrl, requestTemplate: recipe.requestTemplate, queryTemplate: {}, inputParams: recipe.inputParams }) })
      if (!response.ok) throw new Error('save_failed')
      const body = await response.json()
      setAction(body.action)
      setConnectionUrl((current) => clearConnectionDraft({ connectionUrl: current, definitionVersion: 0, testedVersion: null, testedOk: null, activated: false }).connectionUrl)
    } catch { setError(true) } finally { setSaving(false) }
  }
  async function testAction() {
    if (!action || !effectConfirmed) return
    setSaving(true); setError(false)
    try {
      const { data: { session } } = await createClient().auth.getSession()
      const sampleArgs = Object.fromEntries(action.inputParams.map((input) => [input.name, input.sample ?? (input.type === 'boolean' ? true : input.type === 'number' ? 1 : t('testMessage'))]))
      const response = await fetch(`/api/settings/actions/${action.id}/test`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${session?.access_token ?? ''}` }, body: JSON.stringify({ definitionVersion: action.definitionVersion, sampleArgs, confirmedRealEffect: true, invocationId: crypto.randomUUID() }) })
      const body = await response.json().catch(() => null)
      if (!response.ok || !body?.ok) throw new Error('test_failed')
      setAction(body.action); setTested(true)
    } catch { setError(true) } finally { setSaving(false) }
  }
  async function activateAction() {
    if (!action || !tested || selectedAgentIds.length === 0 || (prepareSchedule && !scheduleExpression(scheduleDraft))) return
    setSaving(true); setError(false)
    try {
      const { data: { session } } = await createClient().auth.getSession()
      const expression = prepareSchedule ? scheduleExpression(scheduleDraft) : null
      const schedule = expression && selectedAgentIds[0] ? {
        label: `${action.name} schedule`, schedule: expression,
        prompt: `Use the connected Action “${action.name}” for its reviewed purpose.`,
        agentId: selectedAgentIds[0], enable: false,
      } : undefined
      const generatedSkill = initialContext?.originJobId ? buildGeneratedActionSkill(action, selectedAgentIds) : undefined
      const response = await fetch(`/api/settings/actions/${action.id}/activate`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${session?.access_token ?? ''}` }, body: JSON.stringify({ definitionVersion: action.definitionVersion, directAgentIds: generatedSkill ? [] : selectedAgentIds, memberExposureAcknowledged, idempotencyKey: crypto.randomUUID(), ...(generatedSkill ? { generatedSkill } : {}), ...(schedule ? { schedule } : {}), ...(initialContext?.originJobId ? { originJobId: initialContext.originJobId } : {}) }) })
      const body = await response.json().catch(() => null)
      if (!response.ok || !body?.action) throw new Error('activation_failed')
      setAction(body.action)
    } catch { setError(true) } finally { setSaving(false) }
  }

  if (action) {
    const originHref = actionOriginHref(initialContext?.originJobId ?? action.originJobId)
    const continuation = () => askAgent(buildActionContinuationDraft({ actionName: action.name, provider: action.provider, agentId: selectedAgentIds[0] ?? initialContext?.agentId ?? null, originJobId: initialContext?.originJobId ?? action.originJobId }))
    return <ActionReviewScreen action={action} agents={agents} selectedAgentIds={selectedAgentIds} generatedSkillName={initialContext?.originJobId ? buildGeneratedActionSkill(action, selectedAgentIds).name : null} effectConfirmed={effectConfirmed} memberExposureAcknowledged={memberExposureAcknowledged} tested={tested} saving={saving} error={error} prepareSchedule={prepareSchedule} scheduleDraft={scheduleDraft} scheduleSummary={describeSchedule(scheduleDraft)} onPrepareSchedule={setPrepareSchedule} onScheduleDraft={setScheduleDraft} onEffectConfirmed={setEffectConfirmed} onMemberExposureAcknowledged={setMemberExposureAcknowledged} onToggleAgent={toggleAgent} onTest={testAction} onActivate={activateAction} onDone={onDone} onContinueWithAgent={continuation} onViewOriginJob={originHref ? () => router.push(originHref) : null} onManageAgents={() => router.push('/capabilities?tab=agents')} />
  }

  return <form data-tour="integrations.action-setup" onSubmit={submit} aria-busy={saving} className="space-y-3 rounded-xl border border-border-subtle bg-card/30 p-4">
    <h3 className="text-sm font-semibold">{t('setupTitle')}</h3><p className="text-xs text-muted">{t('setupHint')}</p>
    <label className="block text-xs text-muted">{t('outcome')}<input required value={name} onChange={(event) => setName(event.target.value)} placeholder={t('outcomePlaceholder')} className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground" /></label>
    <label className="block text-xs text-muted">{t('destination')}<select value={provider} onChange={(event) => setProvider(event.target.value as CustomActionRecipeId)} className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground">{CUSTOM_ACTION_RECIPES.map((item) => <option value={item.id} key={item.id}>{item.provider}</option>)}</select></label>
    <label className="block text-xs text-muted">{t('connection')}<input required type="url" value={connectionUrl} onChange={(event) => setConnectionUrl(event.target.value)} placeholder={t('connectionPlaceholder')} className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground" /></label>
    {error && <p role="status" aria-live="polite" className="text-xs text-red-400">{t('failed')}</p>}
    <div className="flex justify-end gap-2"><button type="button" onClick={onDone} className="rounded-lg px-3 py-1.5 text-xs text-muted">{t('cancel')}</button><button disabled={saving} className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-40">{saving ? t('saving') : t('continue')}</button></div>
  </form>
}
