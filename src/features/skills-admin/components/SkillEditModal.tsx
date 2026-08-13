'use client'
import { useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { CopyPlus, Loader2, Trash2, ShieldAlert } from 'lucide-react'
import type { DeckSkillInfo } from '@/features/deck/types'
import type { ConnectedActionOption, CustomSkillInput } from '../types'
import { Modal } from '@/shared/components/Modal'
import { useToast } from '@/shared/components/toast'
import { compactNumber, relativeTime } from '@/features/deck/lib/format'
import { ConnectedActionsPicker } from '@/features/custom-actions/components'

interface SkillEditModalProps {
  skill: DeckSkillInfo
  isOwnerAdmin: boolean
  availableTools: string[]
  availableActions: ConnectedActionOption[]
  existingCategories: string[]
  onUpdate: (id: string, input: Partial<CustomSkillInput>) => Promise<{ ok: boolean; error?: string; reloadPending?: boolean }>
  onDisable: (id: string, hard?: boolean) => Promise<{ ok: boolean; error?: string; reloadPending?: boolean }>
  onCustomize?: () => void
  onClose: () => void
}

function toggleInArray(arr: string[], value: string): string[] {
  return arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value]
}

export function SkillEditModal({
  skill,
  isOwnerAdmin,
  availableTools,
  availableActions,
  existingCategories,
  onUpdate,
  onDisable,
  onCustomize,
  onClose,
}: SkillEditModalProps) {
  const t = useTranslations('capabilities.skills')
  const tDeck = useTranslations('deck.library')
  const tHome = useTranslations('deck.home')
  const locale = useLocale()
  const toast = useToast()

  const isCustom = skill.source === 'custom'
  const skillId = skill.id
  const canEdit = isCustom && isOwnerAdmin && !!skillId

  const [form, setForm] = useState<Partial<CustomSkillInput>>({
    name: skill.name,
    description: skill.description ?? '',
    category: skill.category ?? '',
    tools: skill.tools ?? [],
    prompt: skill.prompt ?? '',
  })
  const [saving, setSaving] = useState(false)
  const [disabling, setDisabling] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showDisableConfirm, setShowDisableConfirm] = useState(false)

  const handleSave = async () => {
    setSaving(true)
    setError(null)
    if (!skillId) return
    const result = await onUpdate(skillId, {
      name: form.name,
      description: form.description || undefined,
      category: form.category || undefined,
      tools: form.tools,
      prompt: form.prompt,
    })
    setSaving(false)
    if (!result.ok) {
      setError(result.error ?? 'Error actualizando la habilidad')
      return
    }
    toast.success(t('toastUpdated') ?? 'Habilidad actualizada')
    if (result.reloadPending) toast.error(t('toastReloadPending'))
    onClose()
  }

  const handleDisable = async (hard = false) => {
    setDisabling(true)
    setError(null)
    if (!skillId) return
    const result = await onDisable(skillId, hard)
    setDisabling(false)
    if (!result.ok) {
      setError(result.error ?? 'Error al deshabilitar/eliminar la habilidad')
      return
    }
    toast.success(hard ? (t('toastDeleted') ?? 'Habilidad eliminada') : (t('toastDisabled') ?? 'Habilidad deshabilitada'))
    if (result.reloadPending) toast.error(t('toastReloadPending'))
    onClose()
  }

  // Read-only modal for shipped skills or member-role users
  if (!canEdit) {
    return (
      <Modal
        open
        onClose={onClose}
        title={skill.name}
        footer={!isCustom && isOwnerAdmin && onCustomize ? (
          <button
            type="button"
            onClick={onCustomize}
            className="ml-auto flex items-center gap-1.5 rounded-lg bg-primary/15 px-3 py-1.5 text-[11px] font-medium text-primary transition-colors hover:bg-primary/20"
          >
            <CopyPlus size={13} aria-hidden="true" />
            {t('customizeSkill')}
          </button>
        ) : undefined}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`deck-chip ${skill.source === 'custom' ? 'deck-chip-demo' : ''}`}>{tHome(`source.${skill.source}`)}</span>
          <span className="deck-chip">{skill.category}</span>
          <span className="ml-auto text-[11px] text-muted">
            {tHome('invocations', { count: compactNumber(skill.invocations, locale) })}
            {skill.lastInvokedAt ? ` · ${relativeTime(skill.lastInvokedAt, locale)}` : ''}
          </span>
        </div>
        {skill.description && <p className="text-xs text-muted">{skill.description}</p>}
        <div>
          <h3 className="deck-card-title mb-1">{tDeck('toolsGranted')}</h3>
          <div className="flex flex-wrap gap-1">
            {skill.tools.length === 0 && <span className="text-xs text-muted">{tDeck('noTools')}</span>}
            {skill.tools.map((tool) => (
              <span key={tool} className="deck-chip">{tool}</span>
            ))}
          </div>
        </div>
        <div>
          <h3 className="deck-card-title mb-1">{tDeck('usedBy')}</h3>
          <div className="flex flex-wrap gap-1">
            {skill.usedByAgents.length === 0 && <span className="text-xs text-muted">{tDeck('noAgents')}</span>}
            {skill.usedByAgents.map((agent) => (
              <span key={agent} className="deck-chip">{agent}</span>
            ))}
          </div>
        </div>
        {skill.prompt && (
          <div>
            <h3 className="deck-card-title mb-1">{tDeck('skillGuide')}</h3>
            <div className="cerebro-md max-h-72 overflow-y-auto rounded-lg border border-border-subtle bg-card-hover/50 p-3 text-xs">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{skill.prompt}</ReactMarkdown>
            </div>
          </div>
        )}
        {!isCustom && isOwnerAdmin && onCustomize && (
          <p className="text-[11px] leading-relaxed text-muted">{t('customizeSkillHint')}</p>
        )}
      </Modal>
    )
  }

  const agentsCount = skill.usedByAgents.length

  return (
    <Modal
      open
      onClose={onClose}
      title={`${t('editSkillTitle') ?? 'Editar Habilidad'}: ${skill.name}`}
      footer={
        <div className="flex items-center justify-between w-full">
          <button
            onClick={() => setShowDisableConfirm(true)}
            disabled={disabling || saving}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors disabled:opacity-50"
          >
            <Trash2 size={12} />
            {t('disable') ?? 'Deshabilitar'}
          </button>
          <div className="flex items-center gap-2">
            <button
              onClick={handleSave}
              disabled={saving || !form.name?.trim()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium bg-primary/15 text-primary hover:bg-primary/20 transition-colors disabled:opacity-50 disabled:pointer-events-none"
            >
              {saving && <Loader2 size={12} className="animate-spin" />}
              {t('save') ?? 'Guardar'}
            </button>
            <button
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg text-[11px] font-medium text-muted hover:text-foreground/85 transition-colors"
            >
              {t('cancel') ?? 'Cancelar'}
            </button>
          </div>
        </div>
      }
    >
      {error && <p className="text-[11px] text-red-400/80 mb-2">{error}</p>}

      {showDisableConfirm ? (
        <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-lg space-y-3">
          <div className="flex items-start gap-2 text-amber-400">
            <ShieldAlert size={16} className="shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-semibold">{t('disableWarningTitle') ?? '¿Deshabilitar o eliminar esta habilidad?'}</p>
              {agentsCount > 0 ? (
                <p className="text-muted/90">
                  {t('disableWarningAgents', { count: agentsCount }) ??
                    `${agentsCount} agente(s) usan actualmente esta habilidad — deshabilitarla afectará su próximo reload a menos que la remuevas de su lista.`}
                </p>
              ) : (
                <p className="text-muted/90">{t('disableWarningNoAgents') ?? 'Esta habilidad no está equipada en ningún agente activo.'}</p>
              )}
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              onClick={() => handleDisable(false)}
              disabled={disabling}
              className="px-2.5 py-1 rounded text-[11px] font-medium bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 transition-colors"
            >
              {t('confirmSoftDisable') ?? 'Deshabilitar (Soft)'}
            </button>
            <button
              onClick={() => handleDisable(true)}
              disabled={disabling || agentsCount > 0}
              title={agentsCount > 0 ? (t('hardDeleteDisabled') ?? 'No se puede eliminar permanentemente si hay agentes usándola') : undefined}
              className="px-2.5 py-1 rounded text-[11px] font-medium bg-red-500/20 text-red-300 hover:bg-red-500/30 transition-colors disabled:opacity-40 disabled:pointer-events-none"
            >
              {t('confirmHardDelete') ?? 'Eliminar Permanentemente'}
            </button>
            <button
              onClick={() => setShowDisableConfirm(false)}
              className="px-2.5 py-1 rounded text-[11px] font-medium text-muted hover:text-foreground/80 transition-colors"
            >
              {t('cancel') ?? 'Cancelar'}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldName') ?? 'Nombre'}</label>
              <input
                type="text"
                value={form.name ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
              />
            </div>
            <div>
              <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldCategory') ?? 'Categoría'}</label>
              <input
                type="text"
                list="edit-category-suggestions"
                value={form.category ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
              />
              <datalist id="edit-category-suggestions">
                {existingCategories.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldDescription') ?? 'Descripción'}</label>
            <input
              type="text"
              value={form.description ?? ''}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
            />
          </div>

          <div>
            <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldPrompt') ?? 'Guía del Agente (SKILL.md)'}</label>
            <textarea
              value={form.prompt ?? ''}
              onChange={(e) => setForm((f) => ({ ...f, prompt: e.target.value }))}
              rows={6}
              className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 font-mono leading-relaxed focus:outline-none focus:ring-1 focus:ring-primary/50"
            />
          </div>

          {availableTools.length > 0 && (
            <div>
              <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldTools') ?? 'Herramientas (Allowlist)'}</label>
              <div className="mt-1.5 grid grid-cols-2 gap-1 max-h-32 overflow-y-auto">
                {availableTools.map((tool) => (
                  <label key={tool} className="flex items-center gap-1.5 text-[11px] text-foreground/75">
                    <input
                      type="checkbox"
                      checked={(form.tools ?? []).includes(tool)}
                      onChange={() => setForm((f) => ({ ...f, tools: toggleInArray(f.tools ?? [], tool) }))}
                    />
                    <span className="truncate font-mono">{tool}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
          {availableActions.length > 0 && (
            <div>
              <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('connectedActions')}</label>
              <p className="mt-1 text-[10px] text-muted">{t('connectedActionsHint')}</p>
              <ConnectedActionsPicker actions={availableActions} selectedIds={(form.tools ?? []).filter((id) => availableActions.some((action) => action.id === id))} onChange={(actionIds) => setForm((current) => ({ ...current, tools: [...(current.tools ?? []).filter((id) => !availableActions.some((action) => action.id === id)), ...actionIds] }))} />
            </div>
          )}
        </>
      )}
    </Modal>
  )
}
