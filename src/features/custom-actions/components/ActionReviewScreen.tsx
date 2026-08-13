'use client'

import { useTranslations } from 'next-intl'
import type { SafeCustomActionDetail } from '../types'
import { canActivateDirectSetup } from '../lib/setup-state'
import { ScheduleBuilder } from '@/features/cron/components/ScheduleBuilder'
import type { ScheduleDraft } from '@/features/cron/lib/schedule-builder'

interface ActionReviewScreenProps {
  action: SafeCustomActionDetail
  agents: Array<{ id: string; visibleToRoles: string[] }>
  selectedAgentIds: string[]
  generatedSkillName: string | null
  effectConfirmed: boolean
  memberExposureAcknowledged: boolean
  tested: boolean
  saving: boolean
  error: boolean
  prepareSchedule: boolean
  scheduleDraft: ScheduleDraft
  scheduleSummary: string | null
  onPrepareSchedule: (value: boolean) => void
  onScheduleDraft: (value: ScheduleDraft) => void
  onEffectConfirmed: (value: boolean) => void
  onMemberExposureAcknowledged: (value: boolean) => void
  onToggleAgent: (id: string) => void
  onTest: () => void
  onActivate: () => void
  onDone: () => void
  onContinueWithAgent: () => void
  onViewOriginJob: (() => void) | null
  onManageAgents: () => void
}

/** The plain-language review boundary before an Action can reach an Agent. */
export function ActionReviewScreen({
  action, agents, selectedAgentIds, generatedSkillName, effectConfirmed, memberExposureAcknowledged,
  tested, saving, error, onEffectConfirmed, onMemberExposureAcknowledged,
  onToggleAgent, onTest, onActivate, prepareSchedule, scheduleDraft, scheduleSummary,
  onPrepareSchedule, onScheduleDraft, onDone, onContinueWithAgent, onViewOriginJob, onManageAgents,
}: ActionReviewScreenProps) {
  const t = useTranslations('capabilities.integrations.connectedActions')
  const requiresMemberAcknowledgement = selectedAgentIds.some((id) => agents.find((agent) => agent.id === id)?.visibleToRoles.includes('member'))
  const canActivate = canActivateDirectSetup({ definitionVersion: action.definitionVersion, testedVersion: tested ? action.definitionVersion : null, testedOk: tested, activated: action.isActive }, selectedAgentIds, memberExposureAcknowledged, requiresMemberAcknowledgement) && (!prepareSchedule || scheduleSummary !== null)
  if (action.isActive) return <section className="space-y-3 rounded-xl border border-border-subtle bg-card/30 p-4">
    <h3 className="text-sm font-semibold">{t('reviewTitle')}</h3>
    <p role="status" className="text-xs text-muted">{t('activationSaved', { name: action.name })}</p>
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={onContinueWithAgent} className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">{t('continueWithAgent')}</button>
      {onViewOriginJob && <button type="button" onClick={onViewOriginJob} className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground">{t('returnToOrigin')}</button>}
      <button type="button" onClick={onManageAgents} className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground">{t('manageAgentAccess')}</button>
      <button type="button" onClick={onDone} className="rounded-lg px-3 py-1.5 text-xs text-muted">{t('returnToActions')}</button>
    </div>
  </section>
  return <section aria-busy={saving} className="space-y-3 rounded-xl border border-border-subtle bg-card/30 p-4">
    <h3 className="text-sm font-semibold">{t('reviewTitle')}</h3>
    <p className="text-xs text-muted">{t('reviewHint', { name: action.name, host: action.endpointHost ?? '' })}</p>
    <label className="flex items-start gap-2 text-xs text-foreground/85"><input type="checkbox" checked={effectConfirmed} onChange={(event) => onEffectConfirmed(event.target.checked)} /><span>{t('effectConfirmation')}</span></label>
    <button type="button" disabled={saving || !effectConfirmed || tested} onClick={onTest} className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground disabled:opacity-40">{saving ? t('testing') : tested ? t('tested') : t('runTest')}</button>
      {tested && <>
      <div className="space-y-1"><p className="text-xs font-medium text-foreground/85">{t('grantTitle')}</p><p className="text-xs text-muted">{t('grantHint')}</p>{agents.map((agent) => <label key={agent.id} className="flex items-center gap-2 text-xs text-foreground/85"><input type="checkbox" checked={selectedAgentIds.includes(agent.id)} onChange={() => onToggleAgent(agent.id)} />{agent.id}</label>)}</div>
      {generatedSkillName && <p className="rounded-md border border-border-subtle bg-card-hover/40 px-2.5 py-2 text-xs text-muted">{t('generatedSkillPlan', { name: generatedSkillName })}</p>}
      <div className="rounded-lg border border-border-subtle p-3"><label className="flex items-start gap-2 text-xs text-foreground/85"><input type="checkbox" checked={prepareSchedule} onChange={(event) => onPrepareSchedule(event.target.checked)} /><span>{t('prepareSchedule')}</span></label>{prepareSchedule && <div className="mt-3 space-y-2"><ScheduleBuilder value={scheduleDraft} onChange={onScheduleDraft} /><p className="text-xs text-muted">{scheduleSummary ?? t('scheduleInvalid')}</p><p className="text-xs text-muted">{t('scheduleDisabledHint')}</p></div>}</div>
      {requiresMemberAcknowledgement && <label className="flex items-start gap-2 text-xs text-foreground/85"><input type="checkbox" checked={memberExposureAcknowledged} onChange={(event) => onMemberExposureAcknowledged(event.target.checked)} /><span>{t('memberExposureAcknowledgement')}</span></label>}
      <button type="button" disabled={saving || !canActivate} onClick={onActivate} className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-40">{saving ? t('saving') : t('activate')}</button>
    </>}
    {error && <p role="status" aria-live="polite" className="text-xs text-red-400">{t('failed')}</p>}
  </section>
}
