'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { ArrowLeft, Blocks, Briefcase, Loader2, Rocket, Trash2 } from 'lucide-react'
import type { AgentDetail, AgentCapabilities, AgentOption, AgentPatch, MutationOutcome } from '../hooks/useAgentFleet'
import type { SafeAgentEquipment } from '@/lib/mcp-connections/types'
import type { computeEquipmentSave } from '../lib/agent-equipment-selection'
import { AgentAvatar } from '@/shared/components/AgentAvatar'
import { useToast } from '@/shared/components/toast'
import { AgentReviewEquipment } from './AgentReviewEquipment'

interface BlueprintContext {
  blueprint: { id: string; name: string; description: string; requires: string } | null
  department: { id: string; name: string; color: string } | null
  jobs: { id: string; name: string; department: string }[]
}

function toggleInArray(arr: string[], value: string): string[] {
  return arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value]
}

interface AgentReviewScreenProps {
  agent: AgentDetail
  capabilities: AgentCapabilities
  models: AgentOption[]
  efforts: AgentOption[]
  onUpdate: (id: string, patch: AgentPatch) => Promise<MutationOutcome>
  onActivate: (id: string) => Promise<MutationOutcome>
  onDiscard: (id: string) => Promise<MutationOutcome>
  /** agent-mcp-equipment PRP 03 — the Equipment card's read/write actions, provider-neutral. */
  onFetchEquipment: (agentId: string) => Promise<{ ok: true; equipment: SafeAgentEquipment } | { ok: false; error: string }>
  onSaveEquipment: (agentId: string, save: ReturnType<typeof computeEquipmentSave>, memberExposureAcknowledged: boolean) => Promise<MutationOutcome>
  onDone: () => void
}

// agent-blueprint-hiring-flow PRP 02 — the "review this hire" screen a fresh
// draft (POST /api/settings/agents/hire, PRP 01) opens into. A dedicated
// full-page panel, not AgentDetailModal (decision 3, epic README): the field
// set overlaps heavily with that modal's edit mode, but rebuilding it here
// as its own smaller form — rather than extracting shared sub-components out
// of an already-large, working, well-exercised modal — keeps this addition's
// blast radius to "new code only", at the cost of some duplication. Judgment
// call documented per this epic's own established pattern.
export function AgentReviewScreen({
  agent,
  capabilities,
  models,
  efforts,
  onUpdate,
  onActivate,
  onDiscard,
  onFetchEquipment,
  onSaveEquipment,
  onDone,
}: AgentReviewScreenProps) {
  const t = useTranslations('settings.agents')
  const tReview = useTranslations('settings.agents.review')
  const toast = useToast()

  const [context, setContext] = useState<BlueprintContext | null>(null)
  useEffect(() => {
    let mounted = true
    async function load() {
      try {
        const res = await fetch(`/api/settings/agents/${agent.id}/blueprint-context`)
        if (res.ok && mounted) setContext(await res.json())
      } catch {
        // Context is a helpful extra, not required to review/activate.
      }
    }
    void load()
    return () => { mounted = false }
  }, [agent.id])

  const [equipment, setEquipment] = useState<SafeAgentEquipment | null>(null)
  useEffect(() => {
    let mounted = true
    void (async () => {
      const result = await onFetchEquipment(agent.id)
      if (mounted && result.ok) setEquipment(result.equipment)
    })()
    return () => { mounted = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agent.id])

  const [form, setForm] = useState(() => ({
    name: agent.name,
    persona: agent.persona,
    // A freshly-hired draft has model/effort left null (falls back to the
    // daemon's env defaults) — GET coerces that to '', which doesn't match
    // any <option> and, if never touched, would submit an empty string
    // straight into a schema requiring min(1). Same first-option fallback
    // NewAgentForm.tsx already uses for the same reason.
    model: agent.model || models[0]?.value || '',
    effort: agent.effort || efforts[0]?.value || '',
    unrestricted: agent.tools === null,
    tools: agent.tools ?? [],
    skills: agent.skills ?? [],
  }))
  const [saving, setSaving] = useState(false)
  const [activating, setActivating] = useState(false)
  const [confirmingDiscard, setConfirmingDiscard] = useState(false)
  const [discarding, setDiscarding] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSaveAndActivate = async () => {
    setSaving(true)
    setError(null)
    const saveResult = await onUpdate(agent.id, {
      name: form.name,
      persona: form.persona,
      model: form.model,
      effort: form.effort,
      tools: form.unrestricted ? null : form.tools,
      skills: form.skills.length > 0 ? form.skills : null,
    })
    setSaving(false)
    if (!saveResult.ok) {
      setError(saveResult.error)
      return
    }
    setActivating(true)
    const activateResult = await onActivate(agent.id)
    setActivating(false)
    if (!activateResult.ok) {
      setError(activateResult.error)
      return
    }
    toast.success(tReview('toastActivated'))
    if (saveResult.reloadPending || activateResult.reloadPending) toast.error(t('toastReloadPending'))
    onDone()
  }

  const handleDiscard = async () => {
    setDiscarding(true)
    const result = await onDiscard(agent.id)
    setDiscarding(false)
    if (!result.ok) {
      setError(result.error)
      setConfirmingDiscard(false)
      return
    }
    toast.success(tReview('toastDiscarded'))
    if (result.reloadPending) toast.error(t('toastReloadPending'))
    onDone()
  }

  return (
    <div data-tour="agents.review-screen" className="space-y-5">
      <button
        type="button"
        onClick={onDone}
        className="flex items-center gap-1.5 text-xs font-medium text-muted hover:text-foreground transition-colors"
      >
        <ArrowLeft size={13} />
        {tReview('backToList')}
      </button>

      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle pb-4">
        <div className="flex items-center gap-3">
          <AgentAvatar agent={agent} size={40} />
          <div>
            <h2 className="text-lg font-bold font-serif text-foreground">{tReview('title')}</h2>
            <p className="text-xs text-muted mt-0.5">{tReview('subtitle')}</p>
          </div>
        </div>
      </div>

      {context?.blueprint && (
        <section className="solid-card p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <Blocks className="size-4 text-gold" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted/80">{tReview('blueprintContext')}</h3>
            {context.department && (
              <span
                className="rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold"
                style={{
                  backgroundColor: `color-mix(in srgb, ${context.department.color} 15%, transparent)`,
                  color: context.department.color,
                }}
              >
                {context.department.name}
              </span>
            )}
          </div>
          <p className="text-sm font-semibold text-foreground">{context.blueprint.name}</p>
          <p className="text-xs text-muted leading-relaxed">{context.blueprint.description}</p>
          {context.jobs.length > 0 && (
            <div className="pt-2 border-t border-border-subtle/60 space-y-1">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted/80">
                <Briefcase className="size-3" />
                {tReview('ownedJobsTitle', { count: context.jobs.length })}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {context.jobs.map((job) => (
                  <Link
                    key={job.id}
                    href={`/autonomia?dept=${job.department}&job=${job.id}`}
                    className="deck-chip hover:bg-card-active transition-colors"
                  >
                    {job.name}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {equipment && (
        <AgentReviewEquipment
          agent={agent}
          equipment={equipment}
          blueprintId={context?.blueprint?.id ?? null}
          onSave={onSaveEquipment}
        />
      )}

      {error && <p className="text-xs text-red-400 bg-red-500/10 p-2.5 rounded-lg border border-red-500/20">{error}</p>}

      <div className="space-y-3">
        <div>
          <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('fieldName')}</label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            className="mt-1 w-full text-xs bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('fieldModel')}</label>
            <select
              value={form.model}
              onChange={(e) => setForm((f) => ({ ...f, model: e.target.value }))}
              className="mt-1 w-full text-xs bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            >
              {models.map((m) => (
                <option key={m.value} value={m.value}>{m.displayName}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('fieldEffort')}</label>
            <select
              value={form.effort}
              onChange={(e) => setForm((f) => ({ ...f, effort: e.target.value }))}
              className="mt-1 w-full text-xs bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            >
              {efforts.map((e) => (
                <option key={e.value} value={e.value}>{e.displayName}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('fieldPersona')}</label>
          <textarea
            value={form.persona}
            onChange={(e) => setForm((f) => ({ ...f, persona: e.target.value }))}
            rows={5}
            className="mt-1 w-full text-xs bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground font-mono leading-relaxed focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        {capabilities.skills.length > 0 && (
          <div>
            <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('fieldSkills')}</label>
            <p className="mt-1 text-[10px] text-muted">{t('fieldSkillsHint')}</p>
            <div className="mt-1.5 grid grid-cols-2 gap-1 max-h-28 overflow-y-auto p-1.5 border border-border-subtle rounded-lg">
              {capabilities.skills.map((skill) => (
                <label key={skill} className="flex items-center gap-1.5 text-[11px] text-foreground/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.skills.includes(skill)}
                    onChange={() => setForm((f) => ({ ...f, skills: toggleInArray(f.skills, skill) }))}
                  />
                  <span className="truncate">{skill}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        <details className="rounded-lg border border-border-subtle bg-card/30 p-2">
          <summary className="cursor-pointer text-[10px] font-medium uppercase tracking-wider text-primary/80">
            {t('advancedAccessTitle')}
          </summary>
          <p className="mt-2 text-[10px] text-muted">{t('advancedAccessHint')}</p>
          <label className="mt-2 flex cursor-pointer items-center gap-2 text-[10px] text-foreground/85">
            <input
              type="checkbox"
              checked={form.unrestricted}
              onChange={(e) => setForm((f) => ({ ...f, unrestricted: e.target.checked }))}
            />
            {t('fieldUnrestricted')}
          </label>
          {form.unrestricted && <p className="mt-1 text-[10px] text-amber-400/90">{t('fieldUnrestrictedHint')}</p>}
          {!form.unrestricted && (
            <div className="mt-3">
              <label className="text-[10px] font-medium uppercase tracking-wider text-primary/80">{t('fieldExtraTools')}</label>
              <p className="mt-1 text-[10px] text-muted">{t('fieldExtraToolsHint')}</p>
              <div className="mt-1.5 grid grid-cols-2 gap-1 max-h-36 overflow-y-auto p-1.5 border border-border-subtle rounded-lg">
                {capabilities.tools.map((tool) => (
                  <label key={tool} className="flex items-center gap-1.5 text-[11px] text-foreground/80 cursor-pointer">
                    <input type="checkbox" checked={form.tools.includes(tool)} onChange={() => setForm((f) => ({ ...f, tools: toggleInArray(f.tools, tool) }))} />
                    <span className="truncate">{tool}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </details>
      </div>

      <div className="flex items-center justify-between gap-2 pt-3 border-t border-border-subtle">
        {confirmingDiscard ? (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted">{tReview('discardConfirm')}</span>
            <button
              onClick={handleDiscard}
              disabled={discarding}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50"
            >
              {discarding && <Loader2 size={12} className="animate-spin" />}
              {tReview('discardConfirmYes')}
            </button>
            <button
              onClick={() => setConfirmingDiscard(false)}
              className="px-2.5 py-1 rounded-lg font-medium text-muted hover:text-foreground transition-colors"
            >
              {t('cancel')}
            </button>
          </div>
        ) : (
          <button
            onClick={() => setConfirmingDiscard(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-red-400/80 hover:bg-red-500/10 transition-colors"
          >
            <Trash2 size={12} />
            {tReview('discard')}
          </button>
        )}

        <button
          onClick={handleSaveAndActivate}
          disabled={saving || activating || !form.name.trim()}
          className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
        >
          {(saving || activating) ? <Loader2 size={12} className="animate-spin" /> : <Rocket size={12} />}
          {tReview('activate')}
        </button>
      </div>
    </div>
  )
}
