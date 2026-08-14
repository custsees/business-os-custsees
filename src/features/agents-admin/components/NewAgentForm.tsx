'use client'
import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Loader2, Search, Sparkles } from 'lucide-react'
import type { AgentCapabilities, AgentOption, AgentCreatePayload, MutationOutcome } from '../hooks/useAgentFleet'
import { blueprintOptionsForMode } from '../hooks/useAgentFleet'
import { Modal } from '@/shared/components/Modal'
import { useToast } from '@/shared/components/toast'
import { AgentAvatar } from '@/shared/components/AgentAvatar'
import { ConnectedActionsPicker } from '@/features/custom-actions/components'
import type { SafeAgentEquipmentConnection } from '@/lib/mcp-connections/types'
import { AgentEquipmentPicker } from './AgentEquipmentPicker'
import { computeEquipmentSave, type AgentEquipmentSelectionMap } from '../lib/agent-equipment-selection'

type Role = 'owner' | 'admin' | 'member'

interface NewAgentFormProps {
  capabilities: AgentCapabilities
  models: AgentOption[]
  efforts: AgentOption[]
  onCreate: (payload: AgentCreatePayload) => Promise<MutationOutcome>
  /** agent-mcp-equipment PRP 03 — the picker's connection menu; there's no agent id to key a per-agent read on yet. */
  onFetchEquipmentCatalog: () => Promise<{ ok: true; connections: SafeAgentEquipmentConnection[] } | { ok: false; error: string }>
  onSaveEquipment: (agentId: string, save: ReturnType<typeof computeEquipmentSave>, memberExposureAcknowledged: boolean) => Promise<MutationOutcome>
  onDone: () => void
}

function toggleInArray(arr: string[], value: string): string[] {
  return arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value]
}

const emptyForm = (defaultModel: string, defaultEffort: string) => ({
  id: '',
  name: '',
  description: '',
  persona: '',
  model: defaultModel,
  effort: defaultEffort,
  category: '',
  // A new agent starts with only the capabilities provided by its selected
  // skills. Broad or one-off system access is an intentional advanced choice.
  unrestricted: false,
  tools: [] as string[],
  skills: [] as string[],
  customActionIds: [] as string[],
  blueprintIds: [] as string[],
  canDelegateTo: [] as string[],
  visibleToRoles: ['owner', 'admin'] as Role[],
  avatar: '',
  color: '',
})

export function NewAgentForm({ capabilities, models, efforts, onCreate, onFetchEquipmentCatalog, onSaveEquipment, onDone }: NewAgentFormProps) {
  const t = useTranslations('settings.agents')
  const tEquip = useTranslations('settings.agents.equipment')
  const toast = useToast()
  const [form, setForm] = useState(() => emptyForm(models[0]?.value ?? '', efforts[0]?.value ?? ''))
  const [toolQuery, setToolQuery] = useState('')
  const [skillQuery, setSkillQuery] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [equipmentCatalog, setEquipmentCatalog] = useState<SafeAgentEquipmentConnection[]>([])
  const [equipmentSelection, setEquipmentSelection] = useState<AgentEquipmentSelectionMap>({})
  const [equipmentAck, setEquipmentAck] = useState(false)
  useEffect(() => {
    let mounted = true
    void (async () => {
      const result = await onFetchEquipmentCatalog()
      if (mounted && result.ok) setEquipmentCatalog(result.connections)
    })()
    return () => { mounted = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const idValid = /^[a-z0-9-]+$/.test(form.id)
  const catalogUnavailable = models.length === 0
  const requiresEquipmentAck = form.visibleToRoles.includes('member') && Object.keys(equipmentSelection).length > 0

  const handleCreate = async () => {
    setSaving(true)
    setError(null)
    const result = await onCreate({
      id: form.id,
      name: form.name,
      description: form.description || undefined,
      persona: form.persona,
      model: form.model,
      effort: form.effort,
      category: form.category.trim() || undefined,
      tools: form.unrestricted ? null : form.tools,
      skills: form.skills.length > 0 ? form.skills : null,
      customActionIds: form.customActionIds.length > 0 ? form.customActionIds : null,
      blueprintIds: form.blueprintIds.length > 0 ? form.blueprintIds : null,
      canDelegateTo: form.canDelegateTo,
      visibleToRoles: form.visibleToRoles,
      avatar: form.avatar.trim() || undefined,
      color: form.color.trim() || undefined,
    })
    if (!result.ok) {
      setSaving(false)
      setError(result.error)
      return
    }

    // Two-write flow: the agent id must exist before equipment can target it
    // (equip_agent_mcp_connection needs a real row to lock). A fresh agent
    // starts with nothing granted, so every catalog entry projects as
    // isGranted: false — computeEquipmentSave against that baseline turns
    // every checked connection into a grant and never a revoke.
    const save = computeEquipmentSave(
      equipmentSelection,
      equipmentCatalog.map((c) => ({ slug: c.slug, isGranted: false, definitionVersion: c.definitionVersion })),
    )
    if (save.connections.length > 0) {
      const equipResult = await onSaveEquipment(form.id, save, equipmentAck)
      if (!equipResult.ok) {
        setSaving(false)
        toast.error(tEquip('createdButEquipmentFailed'))
        onDone()
        return
      }
    }

    setSaving(false)
    toast.success(t('toastSaved'))
    if (result.reloadPending) toast.error(t('toastReloadPending'))
    onDone()
  }

  const roleOptions: { value: Role; label: string }[] = [
    { value: 'owner', label: t('roleOwner') },
    { value: 'admin', label: t('roleAdmin') },
    { value: 'member', label: t('roleMember') },
  ]

  const toolCategories = capabilities.toolCategories ?? []
  const filteredTools = capabilities.tools.filter((t) =>
    toolQuery.trim() ? t.toLowerCase().includes(toolQuery.toLowerCase()) : true,
  )

  const filteredSkills = capabilities.skills.filter((s) =>
    skillQuery.trim() ? s.toLowerCase().includes(skillQuery.toLowerCase()) : true,
  )

  return (
    <Modal
      open
      onClose={onDone}
      title={t('newAgentTitle')}
      footer={
        <div className="flex items-center gap-2">
          <button
            onClick={handleCreate}
            disabled={saving || !form.name.trim() || !idValid || catalogUnavailable || (requiresEquipmentAck && !equipmentAck)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium bg-primary/15 text-primary hover:bg-primary/20 transition-colors disabled:opacity-50 disabled:pointer-events-none"
          >
            {saving && <Loader2 size={12} className="animate-spin" />}
            {t('create')}
          </button>
          <button
            onClick={onDone}
            className="px-3 py-1.5 rounded-lg text-[11px] font-medium text-muted hover:text-foreground/85 transition-colors"
          >
            {t('cancel')}
          </button>
        </div>
      }
    >
      <p className="text-[10px] text-muted/70">{t('newAgentHint')}</p>

      {error && <p className="text-[11px] text-red-400/80">{error}</p>}
      {catalogUnavailable && <p className="text-[11px] text-amber-400/80">{t('modelCatalogUnavailable')}</p>}

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldName')}</label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
          />
        </div>
        <div>
          <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldId')}</label>
          <input
            type="text"
            value={form.id}
            onChange={(e) => setForm((f) => ({ ...f, id: e.target.value.toLowerCase() }))}
            placeholder="price-scout"
            className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 font-mono focus:outline-none focus:ring-1 focus:ring-primary/50"
          />
          {form.id.length > 0 && !idValid && (
            <p className="text-[9.5px] text-red-400/70 mt-0.5">{t('fieldIdHint')}</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldDescription')}</label>
          <input
            type="text"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
          />
        </div>
        <div>
          <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldCategory')}</label>
          <input
            type="text"
            value={form.category}
            onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
            placeholder={t('fieldCategoryPlaceholder')}
            className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
          />
        </div>
      </div>

      <div className="grid grid-cols-[auto_1fr_1fr] items-end gap-2">
        <AgentAvatar agent={{ id: form.id || 'preview', name: form.name, avatar: form.avatar || undefined, color: form.color || undefined }} size={36} />
        <div>
          <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldAvatar')}</label>
          <input
            type="text"
            value={form.avatar}
            onChange={(e) => setForm((f) => ({ ...f, avatar: e.target.value }))}
            placeholder={t('fieldAvatarPlaceholder')}
            maxLength={8}
            className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
          />
        </div>
        <div>
          <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldColor')}</label>
          <input
            type="text"
            value={form.color}
            onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))}
            placeholder={t('fieldColorPlaceholder')}
            maxLength={32}
            className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 font-mono focus:outline-none focus:ring-1 focus:ring-primary/50"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldModel')}</label>
          <select
            value={form.model}
            onChange={(e) => setForm((f) => ({ ...f, model: e.target.value }))}
            disabled={catalogUnavailable}
            className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50 disabled:opacity-50"
          >
            {models.map((m) => (
              <option key={m.value} value={m.value} title={m.description}>{m.displayName}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldEffort')}</label>
          <select
            value={form.effort}
            onChange={(e) => setForm((f) => ({ ...f, effort: e.target.value }))}
            className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
          >
            {efforts.map((e) => (
              <option key={e.value} value={e.value} title={e.description}>{e.displayName}</option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldPersona')}</label>
        <textarea
          value={form.persona}
          onChange={(e) => setForm((f) => ({ ...f, persona: e.target.value }))}
          placeholder={t('personaPlaceholder')}
          rows={4}
          className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 font-mono leading-relaxed focus:outline-none focus:ring-1 focus:ring-primary/50"
        />
      </div>

      {capabilities.skills.length > 0 && (
        <div className="mt-2 space-y-2 border border-border-subtle/50 rounded-lg p-2 bg-card/30">
          <div className="flex items-center justify-between">
            <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldSkills')}</label>
          </div>
          <p className="text-[10px] text-muted">{t('fieldSkillsHint')}</p>
          <div className="relative">
            <Search size={12} className="absolute left-2.5 top-2 text-muted" />
            <input
              type="text"
              value={skillQuery}
              onChange={(e) => setSkillQuery(e.target.value)}
              placeholder={t.has('searchSkillsPlaceholder') ? t('searchSkillsPlaceholder') : 'Buscar skills por nombre...'}
              className="w-full text-[11px] pl-7 pr-2.5 py-1 bg-card/80 border border-border-subtle rounded-md text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
            />
          </div>
          <div className="max-h-32 overflow-y-auto grid grid-cols-2 gap-1 pr-1">
            {filteredSkills.map((skill) => (
              <label key={skill} className="flex items-center gap-1.5 text-[11px] text-foreground/75 cursor-pointer">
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

      <details className="mt-2 rounded-lg border border-border-subtle/50 bg-card/30 p-2">
        <summary className="cursor-pointer text-[10px] font-medium uppercase tracking-wider text-blue-400/70">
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
            <label className="text-[10px] font-medium uppercase tracking-wider text-blue-400/50">{t('fieldExtraTools')}</label>
            <p className="text-[10px] text-muted">{t('fieldExtraToolsHint')}</p>
            <div className="relative">
              <Search size={12} className="absolute left-2.5 top-2 text-muted" />
              <input
                type="text"
                value={toolQuery}
                onChange={(e) => setToolQuery(e.target.value)}
                placeholder={t('searchToolsPlaceholder')}
                className="w-full text-[11px] pl-7 pr-2.5 py-1 bg-card/80 border border-border-subtle rounded-md text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
              />
            </div>
            <div className="max-h-40 overflow-y-auto space-y-3 pr-1">
              {toolCategories.length > 0 ? (
                toolCategories.map((cat) => {
                  const catTools = cat.tools.filter((tool) => filteredTools.includes(tool))
                  if (catTools.length === 0) return null
                  return (
                    <div key={cat.id}>
                      <span className="text-[9.5px] font-semibold text-primary/80 uppercase tracking-wider block mb-1">
                        {t.has(`toolCategories.${cat.id}`) ? t(`toolCategories.${cat.id}`) : cat.label}
                      </span>
                      <div className="grid grid-cols-2 gap-1">
                        {catTools.map((tool) => (
                          <label key={tool} className="flex items-center gap-1.5 text-[11px] text-foreground/75 cursor-pointer">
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
                  {filteredTools.map((tool) => (
                    <label key={tool} className="flex items-center gap-1.5 text-[11px] text-foreground/75 cursor-pointer">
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

      {(capabilities.actions?.length ?? 0) > 0 && (
        <div className="mt-2 space-y-2 border border-border-subtle/50 rounded-lg p-2 bg-card/30">
          <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldConnectedActions')}</label>
          <p className="text-[10px] text-muted">{t('fieldConnectedActionsHint')}</p>
          <ConnectedActionsPicker actions={capabilities.actions ?? []} selectedIds={form.customActionIds} onChange={(customActionIds) => setForm((current) => ({ ...current, customActionIds }))} />
        </div>
      )}

      <div className="mt-2 space-y-2" data-tour="agents.equipment-picker">
        <div className="flex items-center gap-1.5">
          <Sparkles size={11} className="text-primary" />
          <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{tEquip('title')}</label>
        </div>
        <p className="text-[10px] text-muted">{tEquip('hint')}</p>
        {equipmentCatalog.length > 0 ? (
          <>
            <AgentEquipmentPicker connections={equipmentCatalog} selection={equipmentSelection} onChange={setEquipmentSelection} blueprintId={null} />
            {requiresEquipmentAck && (
              <label className="flex items-start gap-2 text-[10px] text-foreground/80">
                <input type="checkbox" checked={equipmentAck} onChange={(e) => setEquipmentAck(e.target.checked)} className="mt-0.5" />
                <span>{tEquip('memberExposureAcknowledgement')}</span>
              </label>
            )}
          </>
        ) : (
          <p className="text-[10px] text-muted italic">{tEquip('noConnectionsConfigured')}</p>
        )}
      </div>

      {blueprintOptionsForMode(capabilities.blueprints, null).length > 0 && (
        <div>
          <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldBlueprints')}</label>
          <div className="mt-1.5 grid grid-cols-2 gap-1 max-h-28 overflow-y-auto">
            {blueprintOptionsForMode(capabilities.blueprints, null).map((blueprint) => (
              <label key={blueprint.id} className="flex items-center gap-1.5 text-[11px] text-foreground/75">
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

      {capabilities.agentIds.length > 0 && (
        <div>
          <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldDelegation')}</label>
          <div className="mt-1.5 grid grid-cols-2 gap-1">
            {capabilities.agentIds.map((id) => (
              <label key={id} className="flex items-center gap-1.5 text-[11px] text-foreground/75">
                <input
                  type="checkbox"
                  checked={form.canDelegateTo.includes(id)}
                  onChange={() => setForm((f) => ({ ...f, canDelegateTo: toggleInArray(f.canDelegateTo, id) }))}
                />
                {id}
              </label>
            ))}
          </div>
        </div>
      )}

      <div>
        <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldVisibleToRoles')}</label>
        <div className="mt-1.5 grid grid-cols-2 gap-1">
          {roleOptions.map((r) => (
            <label key={r.value} className="flex items-center gap-1.5 text-[11px] text-foreground/75">
              <input
                type="checkbox"
                checked={form.visibleToRoles.includes(r.value)}
                onChange={() => setForm((f) => ({
                  ...f,
                  visibleToRoles: f.visibleToRoles.includes(r.value)
                    ? f.visibleToRoles.filter((v) => v !== r.value)
                    : [...f.visibleToRoles, r.value],
                }))}
              />
              {r.label}
            </label>
          ))}
        </div>
      </div>
    </Modal>
  )
}
