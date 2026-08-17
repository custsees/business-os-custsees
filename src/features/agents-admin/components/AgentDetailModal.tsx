'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Pencil, Loader2, Star, Ban, Bot, Wrench, Zap, Eye, Code, Blocks, Trash2, Search, Tag, Sparkles } from 'lucide-react'
import type { AgentDetail, AgentCapabilities, AgentOption, AgentPatch, MutationOutcome } from '../hooks/useAgentFleet'
import { blueprintOptionsForMode } from '../hooks/useAgentFleet'
import type { SafeAgentEquipment } from '@/lib/mcp-connections/types'
import type { computeEquipmentSave } from '../lib/agent-equipment-selection'
import { Modal } from '@/shared/components/Modal'
import { useToast } from '@/shared/components/toast'
import { AgentAvatar } from '@/shared/components/AgentAvatar'
import { ConnectedActionsPicker } from '@/features/custom-actions/components'
import { AgentReviewEquipment } from './AgentReviewEquipment'

type Role = 'owner' | 'admin' | 'member'

interface AgentDetailModalProps {
  agent: AgentDetail
  capabilities: AgentCapabilities
  models: AgentOption[]
  efforts: AgentOption[]
  onClose: () => void
  onUpdate: (id: string, patch: AgentPatch) => Promise<MutationOutcome>
  onDisable: (id: string) => Promise<MutationOutcome>
  /** Hard-delete — reuses the same `?hard=true` route/safety checks as the
   * hire-review screen's Discard (agent-blueprint-hiring-flow PRP 02): only
   * succeeds for a disabled, non-default agent with zero chat_sessions.
   * Shown here for any agent meeting the UI-visible half of that gate
   * (disabled + non-default); the server has the final word via its own
   * isDiscardableDraft() + chat_sessions check, surfaced as an error if it
   * disagrees. */
  onDelete: (id: string) => Promise<MutationOutcome>
  /** agent-mcp-equipment PRP 03 gave the create form and the hire/review
   * screen a tool-level equipment picker but never wired this modal — the
   * only place an already-active agent can be reopened — leaving no way to
   * grant/narrow/revoke MCP tools for an existing agent at all. */
  onFetchEquipment: (agentId: string) => Promise<{ ok: true; equipment: SafeAgentEquipment } | { ok: false; error: string }>
  onSaveEquipment: (agentId: string, save: ReturnType<typeof computeEquipmentSave>, memberExposureAcknowledged: boolean) => Promise<MutationOutcome>
}

function toggleInArray(arr: string[], value: string): string[] {
  return arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value]
}

export function AgentDetailModal({
  agent,
  capabilities,
  models,
  efforts,
  onClose,
  onUpdate,
  onDisable,
  onDelete,
  onFetchEquipment,
  onSaveEquipment,
}: AgentDetailModalProps) {
  const t = useTranslations('settings.agents')
  const tEquip = useTranslations('settings.agents.equipment')
  const toast = useToast()

  const [equipment, setEquipment] = useState<SafeAgentEquipment | null>(null)
  useEffect(() => {
    let mounted = true
    setEquipment(null)
    void (async () => {
      const result = await onFetchEquipment(agent.id)
      if (mounted && result.ok) setEquipment(result.equipment)
    })()
    return () => { mounted = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agent.id])

  const [mode, setMode] = useState<'view' | 'edit'>('view')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [makingDefault, setMakingDefault] = useState(false)
  const [disabling, setDisabling] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [toolQuery, setToolQuery] = useState('')
  const [skillQuery, setSkillQuery] = useState('')

  const [form, setForm] = useState(() => ({
    name: agent.name,
    description: agent.description ?? '',
    persona: agent.persona,
    model: agent.model,
    effort: agent.effort,
    category: agent.category ?? '',
    unrestricted: agent.tools === null,
    tools: agent.tools ?? [],
    skills: agent.skills ?? [],
    customActionIds: agent.customActionIds ?? [],
    blueprintIds: agent.blueprintIds ?? [],
    canDelegateTo: agent.canDelegateTo,
    visibleToRoles: agent.visibleToRoles as Role[],
    avatar: agent.avatar ?? '',
    color: agent.color ?? '',
  }))

  const handleSave = async () => {
    setSaving(true)
    setSaveError(null)
    const result = await onUpdate(agent.id, {
      name: form.name,
      description: form.description,
      persona: form.persona,
      model: form.model,
      effort: form.effort,
      category: form.category.trim() || null,
      tools: form.unrestricted ? null : form.tools,
      skills: form.skills.length > 0 ? form.skills : null,
      customActionIds: form.customActionIds.length > 0 ? form.customActionIds : null,
      blueprintIds: form.blueprintIds.length > 0 ? form.blueprintIds : null,
      canDelegateTo: form.canDelegateTo.length > 0 ? form.canDelegateTo : null,
      visibleToRoles: form.visibleToRoles,
      avatar: form.avatar.trim() || null,
      color: form.color.trim() || null,
    })
    setSaving(false)
    if (!result.ok) {
      setSaveError(result.error)
      return
    }
    toast.success(t('toastSaved'))
    if (result.reloadPending) toast.error(t('toastReloadPending'))
    setMode('view')
  }

  const handleMakeDefault = async () => {
    setMakingDefault(true)
    const result = await onUpdate(agent.id, { default: true })
    setMakingDefault(false)
    if (!result.ok) {
      setSaveError(result.error)
      return
    }
    toast.success(t('toastSaved'))
    if (result.reloadPending) toast.error(t('toastReloadPending'))
  }

  const handleDisable = async () => {
    setDisabling(true)
    const result = await onDisable(agent.id)
    setDisabling(false)
    if (!result.ok) {
      setSaveError(result.error)
      return
    }
    toast.success(t('toastSaved'))
    if (result.reloadPending) toast.error(t('toastReloadPending'))
    onClose()
  }

  const handleDelete = async () => {
    setDeleting(true)
    const result = await onDelete(agent.id)
    setDeleting(false)
    if (!result.ok) {
      setSaveError(result.error)
      setConfirmingDelete(false)
      return
    }
    toast.success(t('toastDeleted'))
    if (result.reloadPending) toast.error(t('toastReloadPending'))
    onClose()
  }

  const otherAgentIds = capabilities.agentIds.filter((id) => id !== agent.id)
  const blueprintOptions = blueprintOptionsForMode(capabilities.blueprints, agent.mode)
  const blueprintNameById = new Map(blueprintOptions.map((b) => [b.id, b.name]))
  const roleOptions: { value: Role; label: string }[] = [
    { value: 'owner', label: t('roleOwner') },
    { value: 'admin', label: t('roleAdmin') },
    { value: 'member', label: t('roleMember') },
  ]

  return (
    <Modal
      open
      onClose={onClose}
      title={mode === 'edit' ? `${t('editTitle')}: ${agent.name}` : agent.name}
      footer={
        mode === 'edit' ? (
          <div className="flex items-center gap-2">
            <button
              onClick={handleSave}
              disabled={saving || !form.name.trim()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {saving && <Loader2 size={12} className="animate-spin" />}
              {t('save')}
            </button>
            <button
              onClick={() => setMode('view')}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-muted hover:text-foreground transition-colors"
            >
              {t('cancel')}
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between w-full gap-2">
            <div className="flex items-center gap-1.5">
              {confirmingDelete ? (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-muted">{t('deleteConfirm')}</span>
                  <button
                    onClick={handleDelete}
                    disabled={deleting}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                  >
                    {deleting && <Loader2 size={12} className="animate-spin" />}
                    {t('deleteConfirmYes')}
                  </button>
                  <button
                    onClick={() => setConfirmingDelete(false)}
                    className="px-2.5 py-1 rounded-lg font-medium text-muted hover:text-foreground transition-colors"
                  >
                    {t('cancel')}
                  </button>
                </div>
              ) : (
                <>
                  {!agent.default && (
                    <button
                      onClick={handleMakeDefault}
                      disabled={makingDefault}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-card-hover hover:bg-card-active text-foreground/80 transition-colors disabled:opacity-50"
                    >
                      {makingDefault ? <Loader2 size={12} className="animate-spin" /> : <Star size={12} className="text-amber-400" />}
                      {t('makeDefault')}
                    </button>
                  )}
                  {!agent.default && agent.isActive && (
                    <button
                      onClick={handleDisable}
                      disabled={disabling}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-red-400/80 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                    >
                      {disabling ? <Loader2 size={12} className="animate-spin" /> : <Ban size={12} />}
                      {t('disable')}
                    </button>
                  )}
                  {!agent.default && !agent.isActive && (
                    <button
                      onClick={() => setConfirmingDelete(true)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-red-400/80 hover:bg-red-500/10 transition-colors"
                    >
                      <Trash2 size={12} />
                      {t('deletePermanently')}
                    </button>
                  )}
                </>
              )}
            </div>
            <button
              onClick={() => setMode('edit')}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-primary/15 text-primary hover:bg-primary/25 transition-colors"
            >
              <Pencil size={12} />
              {t('edit')}
            </button>
          </div>
        )
      }
    >
      <div className="space-y-4">
        {/* Card Header & Badges */}
        <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-border-subtle">
          <AgentAvatar agent={agent} size={32} />
          <div className="flex flex-wrap items-center gap-1.5">
            {agent.default && (
              <span className="deck-chip deck-chip-demo flex items-center gap-1">
                <Star size={10} className="fill-current text-amber-400" />
                {t('default')}
              </span>
            )}
            <span className={`deck-chip ${agent.isActive ? '' : 'opacity-60'}`}>
              {agent.isActive ? 'Activo' : t('disabled')}
            </span>
            <span className="deck-chip">{agent.model}</span>
            <span className="deck-chip">{agent.effort}</span>
          </div>
        </div>

        {saveError && <p className="text-xs text-red-400 bg-red-500/10 p-2.5 rounded-lg border border-red-500/20">{saveError}</p>}

        {mode === 'view' ? (
          <div className="space-y-4 text-xs">
            {agent.description && (
              <div>
                <h3 className="deck-card-title mb-1">{t('fieldDescription')}</h3>
                <p className="text-muted leading-relaxed">{agent.description}</p>
              </div>
            )}

            <div>
              <h3 className="deck-card-title mb-1.5 flex items-center gap-1.5">
                <Code className="size-3.5 text-primary" /> {t('persona')}
              </h3>
              <div className="cerebro-md max-h-56 overflow-y-auto rounded-lg border border-border-subtle bg-card-hover/50 p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap">
                {agent.persona || t('personaPlaceholder')}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <h3 className="deck-card-title mb-1.5 flex items-center gap-1.5">
                  <Wrench className="size-3.5 text-primary" /> {t('effectiveAccessTitle')}
                </h3>
                <p className="mb-1.5 text-[10px] text-muted">{t('effectiveAccessHint')}</p>
                <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto">
                  {agent.effectiveAllowedTools.length === 0 ? (
                    <span className="text-muted">{t('noToolsAllowed')}</span>
                  ) : (
                    agent.effectiveAllowedTools.map((tool) => (
                      <span key={tool} className="deck-chip font-mono text-[10px]">
                        {tool.replace('mcp__business-os__', '')}
                      </span>
                    ))
                  )}
                </div>
              </div>

              <div>
                <h3 className="deck-card-title mb-1.5 flex items-center gap-1.5">
                  <Zap className="size-3.5 text-primary" /> {t('fieldSkills')}
                </h3>
                <p className="mb-1.5 text-[10px] text-muted">{t('fieldSkillsHint')}</p>
                <div className="flex flex-wrap gap-1">
                  {!agent.skills || agent.skills.length === 0 ? (
                    <span className="text-muted">{t('noSkillsGranted')}</span>
                  ) : (
                    agent.skills.map((skill) => (
                      <span key={skill} className="deck-chip">
                        {skill}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div>
              <h3 className="deck-card-title mb-1.5">{t('directAccessTitle')}</h3>
              <p className="mb-1.5 text-[10px] text-muted">{t('directAccessHint')}</p>
              {agent.tools === null ? (
                <span className="deck-chip deck-chip-demo">{t('fieldUnrestricted')}</span>
              ) : agent.tools.length === 0 ? (
                <span className="text-muted">{t('noDirectTools')}</span>
              ) : (
                <div className="flex flex-wrap gap-1">
                  {agent.tools.map((tool) => (
                    <span key={tool} className="deck-chip font-mono text-[10px]">{tool}</span>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="deck-card-title mb-1.5 flex items-center gap-1.5">
                <Blocks className="size-3.5 text-primary" /> {t('fieldBlueprints')}
              </h3>
              <div className="flex flex-wrap gap-1">
                {!agent.blueprintIds || agent.blueprintIds.length === 0 ? (
                  <span className="text-muted">{t('noBlueprintsGranted')}</span>
                ) : (
                  agent.blueprintIds.map((id) => (
                    <span key={id} className="deck-chip">
                      {blueprintNameById.get(id) ?? id}
                    </span>
                  ))
                )}
              </div>
            </div>

            <div>
              <h3 className="deck-card-title mb-1.5 flex items-center gap-1.5">
                <Zap className="size-3.5 text-primary" /> {t('fieldConnectedActions')}
              </h3>
              <div className="flex flex-wrap gap-1">
                {form.customActionIds.length === 0 ? <span className="text-muted">{t('noConnectedActionsGranted')}</span> : form.customActionIds.map((id) => (
                  <span key={id} className="deck-chip">{capabilities.actions?.find((action) => action.id === id)?.name ?? id}</span>
                ))}
              </div>
            </div>

            <div>
              <h3 className="deck-card-title mb-1.5 flex items-center gap-1.5">
                <Sparkles className="size-3.5 text-primary" /> {tEquip('title')}
              </h3>
              <div className="flex flex-wrap gap-1">
                {!equipment || equipment.connections.filter((c) => c.isGranted).length === 0 ? (
                  <span className="text-muted">{tEquip('noneGranted')}</span>
                ) : (
                  equipment.connections.filter((c) => c.isGranted).map((c) => (
                    <span key={c.slug} className="deck-chip">
                      {c.displayName} — {c.grantedTools === undefined ? tEquip('allTools') : tEquip('toolCount', { count: c.grantedTools.length })}
                    </span>
                  ))
                )}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <h3 className="deck-card-title mb-1.5 flex items-center gap-1.5">
                  <Bot className="size-3.5 text-primary" /> Delegación
                </h3>
                <div className="flex flex-wrap gap-1">
                  {agent.canDelegateTo.length === 0 ? (
                    <span className="text-muted">{t('noDelegation')}</span>
                  ) : (
                    agent.canDelegateTo.map((id) => (
                      <span key={id} className="deck-chip">
                        {id}
                      </span>
                    ))
                  )}
                </div>
              </div>

              <div>
                <h3 className="deck-card-title mb-1.5 flex items-center gap-1.5">
                  <Eye className="size-3.5 text-primary" /> Visibilidad por Rol
                </h3>
                <div className="flex flex-wrap gap-1">
                  {agent.visibleToRoles.map((r) => (
                    <span key={r} className="deck-chip capitalize">
                      {r}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* EDIT MODE FORM */
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('fieldName')}</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className="mt-1 w-full text-xs bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
              <div>
                <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('fieldCategory')}</label>
                <input
                  type="text"
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                  placeholder={t('fieldCategoryPlaceholder')}
                  className="mt-1 w-full text-xs bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
            </div>

            <div>
              <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('fieldDescription')}</label>
              <input
                type="text"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="mt-1 w-full text-xs bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            <div className="grid grid-cols-[auto_1fr_1fr] items-end gap-2">
              <AgentAvatar agent={{ id: agent.id, name: form.name, avatar: form.avatar || undefined, color: form.color || undefined }} size={36} />
              <div>
                <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('fieldAvatar')}</label>
                <input
                  type="text"
                  value={form.avatar}
                  onChange={(e) => setForm((f) => ({ ...f, avatar: e.target.value }))}
                  placeholder={t('fieldAvatarPlaceholder')}
                  maxLength={8}
                  className="mt-1 w-full text-xs bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
              <div>
                <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('fieldColor')}</label>
                <input
                  type="text"
                  value={form.color}
                  onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))}
                  placeholder={t('fieldColorPlaceholder')}
                  maxLength={32}
                  className="mt-1 w-full text-xs bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground font-mono focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('fieldModel')}</label>
                <select
                  value={form.model}
                  onChange={(e) => setForm((f) => ({ ...f, model: e.target.value }))}
                  className="mt-1 w-full text-xs bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  {!models.some((m) => m.value === form.model) && (
                    <option value={form.model}>{t('fieldModelNotInCatalog', { id: form.model })}</option>
                  )}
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
                placeholder={t('personaPlaceholder')}
                rows={4}
                className="mt-1 w-full text-xs bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground font-mono leading-relaxed focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            {capabilities.skills.length > 0 && (
              <div className="mt-2 space-y-2 border border-border-subtle rounded-lg p-2 bg-card/30">
                <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('fieldSkills')}</label>
                <p className="text-[10px] text-muted">{t('fieldSkillsHint')}</p>
                <div className="relative">
                  <Search size={12} className="absolute left-2.5 top-2 text-muted" />
                  <input
                    type="text"
                    value={skillQuery}
                    onChange={(e) => setSkillQuery(e.target.value)}
                    placeholder={t.has('searchSkillsPlaceholder') ? t('searchSkillsPlaceholder') : 'Buscar skills por nombre...'}
                    className="w-full text-[11px] pl-7 pr-2.5 py-1 bg-card/80 border border-border-subtle rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
                <div className="max-h-32 overflow-y-auto grid grid-cols-2 gap-1 pr-1">
                  {capabilities.skills
                    .filter((s) => (skillQuery.trim() ? s.toLowerCase().includes(skillQuery.toLowerCase()) : true))
                    .map((skill) => (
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

            {(capabilities.actions?.length ?? 0) > 0 && (
              <div className="mt-2 space-y-2 border border-border-subtle rounded-lg p-2 bg-card/30">
                <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('fieldConnectedActions')}</label>
                <p className="text-[10px] text-muted">{t('fieldConnectedActionsHint')}</p>
                <ConnectedActionsPicker actions={capabilities.actions ?? []} selectedIds={form.customActionIds} onChange={(customActionIds) => setForm((current) => ({ ...current, customActionIds }))} />
              </div>
            )}

            <details className="mt-2 rounded-lg border border-border-subtle bg-card/30 p-2">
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
                <div className="mt-3 space-y-2">
                  <label className="text-[10px] font-medium uppercase tracking-wider text-primary/80">{t('fieldExtraTools')}</label>
                  <p className="text-[10px] text-muted">{t('fieldExtraToolsHint')}</p>
                  <div className="relative">
                    <Search size={12} className="absolute left-2.5 top-2 text-muted" />
                    <input
                      type="text"
                      value={toolQuery}
                      onChange={(e) => setToolQuery(e.target.value)}
                      placeholder={t('searchToolsPlaceholder')}
                      className="w-full text-[11px] pl-7 pr-2.5 py-1 bg-card/80 border border-border-subtle rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                  <div className="max-h-40 overflow-y-auto space-y-3 pr-1">
                    {(capabilities.toolCategories ?? []).length > 0 ? (
                      (capabilities.toolCategories ?? []).map((cat) => {
                        const catTools = cat.tools.filter((tool) => capabilities.tools.includes(tool) && (!toolQuery.trim() || tool.toLowerCase().includes(toolQuery.toLowerCase())))
                        if (catTools.length === 0) return null
                        return (
                          <div key={cat.id}>
                            <span className="text-[9.5px] font-semibold text-primary/80 uppercase tracking-wider block mb-1">
                              {t.has(`toolCategories.${cat.id}`) ? t(`toolCategories.${cat.id}`) : cat.label}
                            </span>
                            <div className="grid grid-cols-2 gap-1">
                              {catTools.map((tool) => (
                                <label key={tool} className="flex items-center gap-1.5 text-[11px] text-foreground/80 cursor-pointer">
                                  <input type="checkbox" checked={form.tools.includes(tool)} onChange={() => setForm((f) => ({ ...f, tools: toggleInArray(f.tools, tool) }))} />
                                  <span className="truncate">{tool}</span>
                                </label>
                              ))}
                            </div>
                          </div>
                        )
                      })
                    ) : (
                      <div className="grid grid-cols-2 gap-1">
                        {capabilities.tools.filter((tool) => !toolQuery.trim() || tool.toLowerCase().includes(toolQuery.toLowerCase())).map((tool) => (
                          <label key={tool} className="flex items-center gap-1.5 text-[11px] text-foreground/80 cursor-pointer">
                            <input type="checkbox" checked={form.tools.includes(tool)} onChange={() => setForm((f) => ({ ...f, tools: toggleInArray(f.tools, tool) }))} />
                            <span className="truncate">{tool}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </details>

            {equipment && (
              <AgentReviewEquipment
                agent={agent}
                equipment={equipment}
                blueprintId={agent.blueprintIds?.[0] ?? null}
                onSave={onSaveEquipment}
              />
            )}

            {blueprintOptions.length > 0 && (
              <div>
                <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('fieldBlueprints')}</label>
                <div className="mt-1.5 grid grid-cols-2 gap-1 max-h-28 overflow-y-auto p-1.5 border border-border-subtle rounded-lg">
                  {blueprintOptions.map((blueprint) => (
                    <label key={blueprint.id} className="flex items-center gap-1.5 text-[11px] text-foreground/80 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.blueprintIds.includes(blueprint.id)}
                        onChange={() => setForm((f) => ({ ...f, blueprintIds: toggleInArray(f.blueprintIds, blueprint.id) }))}
                      />
                      <span className="truncate">{blueprint.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {otherAgentIds.length > 0 && (
              <div>
                <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('fieldDelegation')}</label>
                <div className="mt-1.5 grid grid-cols-2 gap-1 p-1.5 border border-border-subtle rounded-lg">
                  {otherAgentIds.map((id) => (
                    <label key={id} className="flex items-center gap-1.5 text-[11px] text-foreground/80 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.canDelegateTo.includes(id)}
                        onChange={() => setForm((f) => ({ ...f, canDelegateTo: toggleInArray(f.canDelegateTo, id) }))}
                      />
                      <span className="truncate">{id}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('fieldVisibleToRoles')}</label>
              <div className="mt-1.5 flex flex-wrap gap-3 p-1.5 border border-border-subtle rounded-lg">
                {roleOptions.map((r) => (
                  <label key={r.value} className="flex items-center gap-1.5 text-[11px] text-foreground/80 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.visibleToRoles.includes(r.value)}
                      onChange={() =>
                        setForm((f) => ({
                          ...f,
                          visibleToRoles: f.visibleToRoles.includes(r.value)
                            ? f.visibleToRoles.filter((v) => v !== r.value)
                            : [...f.visibleToRoles, r.value],
                        }))
                      }
                    />
                    <span>{r.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
