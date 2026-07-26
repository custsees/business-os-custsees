'use client'
import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Pencil, Loader2, FileText, Star, ChevronDown, ChevronUp, Ban } from 'lucide-react'
import type { AgentDetail, AgentCapabilities, AgentOption, AgentPatch } from '../hooks/useAgentFleet'
import { Modal } from '@/shared/components/Modal'
import { useToast } from '@/shared/components/toast'
import { AgentAvatar } from '@/shared/components/AgentAvatar'

type MutationOutcome = { ok: true } | { ok: false; error: string }
type Role = 'owner' | 'admin' | 'member'

interface AgentCardProps {
  agent: AgentDetail
  capabilities: AgentCapabilities
  models: AgentOption[]
  efforts: AgentOption[]
  onUpdate: (id: string, patch: AgentPatch) => Promise<MutationOutcome>
  onDisable: (id: string) => Promise<MutationOutcome>
}

function toggleInArray(arr: string[], value: string): string[] {
  return arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value]
}

export function AgentCard({ agent, capabilities, models, efforts, onUpdate, onDisable }: AgentCardProps) {
  const t = useTranslations('settings.agents')
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [showPersona, setShowPersona] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [makingDefault, setMakingDefault] = useState(false)
  const [disabling, setDisabling] = useState(false)

  const [form, setForm] = useState(() => ({
    name: agent.name,
    description: agent.description ?? '',
    persona: agent.persona,
    model: agent.model,
    effort: agent.effort,
    unrestricted: agent.tools === null,
    tools: agent.tools ?? [],
    skills: agent.skills ?? [],
    canDelegateTo: agent.canDelegateTo,
    visibleToRoles: agent.visibleToRoles as Role[],
    avatar: agent.avatar ?? '',
    color: agent.color ?? '',
  }))

  const openEdit = () => {
    setForm({
      name: agent.name,
      description: agent.description ?? '',
      persona: agent.persona,
      model: agent.model,
      effort: agent.effort,
      unrestricted: agent.tools === null,
      tools: agent.tools ?? [],
      skills: agent.skills ?? [],
      canDelegateTo: agent.canDelegateTo,
      visibleToRoles: agent.visibleToRoles as Role[],
      avatar: agent.avatar ?? '',
      color: agent.color ?? '',
    })
    setSaveError(null)
    setEditing(true)
  }

  const handleSave = async () => {
    setSaving(true)
    setSaveError(null)
    const result = await onUpdate(agent.id, {
      name: form.name,
      description: form.description,
      persona: form.persona,
      model: form.model,
      effort: form.effort,
      tools: form.unrestricted ? null : form.tools,
      skills: form.skills.length > 0 ? form.skills : null,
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
    setEditing(false)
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
  }

  const otherAgentIds = capabilities.agentIds.filter((id) => id !== agent.id)
  const roleOptions: { value: Role; label: string }[] = [
    { value: 'owner', label: t('roleOwner') },
    { value: 'admin', label: t('roleAdmin') },
    { value: 'member', label: t('roleMember') },
  ]

  return (
    <div className={`bg-card backdrop-blur-xl border border-border rounded-xl p-4 space-y-3 ${!agent.isActive ? 'opacity-60' : ''}`}>
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <AgentAvatar agent={agent} size={28} />
          <h3 className="text-sm font-medium text-foreground/85 truncate">{agent.name}</h3>
          {agent.default && (
            <span className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-medium bg-primary/15 text-primary shrink-0">
              <Star size={10} />
              {t('default')}
            </span>
          )}
          {!agent.isActive && (
            <span className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-medium bg-card-hover text-muted shrink-0">
              <Ban size={10} />
              {t('disabled')}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-card-hover text-muted">{agent.model}</span>
          <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-card-hover text-muted">{agent.effort}</span>
        </div>
      </div>

      {agent.description && <p className="text-[11px] text-muted/80">{agent.description}</p>}

      {saveError && <p className="text-[11px] text-red-400/80">{saveError}</p>}

      {/* Actions */}
      <div className="flex items-center gap-2 pt-1">
        {!agent.default && (
          <button
            onClick={handleMakeDefault}
            disabled={makingDefault}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium bg-card-hover hover:bg-card-active text-muted hover:text-foreground/85 transition-colors disabled:opacity-50"
          >
            {makingDefault ? <Loader2 size={12} className="animate-spin" /> : <Star size={12} />}
            {t('makeDefault')}
          </button>
        )}
        <button
          onClick={() => (editing ? setEditing(false) : openEdit())}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
            editing
              ? 'bg-blue-500/15 text-blue-400/80 hover:bg-blue-500/20'
              : 'bg-card-hover hover:bg-card-active text-muted hover:text-foreground/85'
          }`}
        >
          <Pencil size={12} />
          {t('edit')}
        </button>
        {!agent.default && agent.isActive && (
          <button
            onClick={handleDisable}
            disabled={disabling}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium text-muted hover:text-red-400/80 transition-colors disabled:opacity-50"
          >
            {disabling ? <Loader2 size={12} className="animate-spin" /> : <Ban size={12} />}
            {t('disable')}
          </button>
        )}
        <button
          onClick={() => setShowPersona(!showPersona)}
          className={`ml-auto flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[10px] transition-colors ${
            showPersona ? 'text-blue-400/80' : 'text-muted/80 hover:text-foreground/70'
          }`}
        >
          <FileText size={12} />
          {t('persona')}
          {showPersona ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
        </button>
      </div>

      {/* Edit modal */}
      <Modal
        open={editing}
        onClose={() => setEditing(false)}
        title={t('editTitle')}
        footer={
          <div className="flex items-center gap-2">
            <button
              onClick={handleSave}
              disabled={saving || !form.name.trim()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium bg-primary/15 text-primary hover:bg-primary/20 transition-colors disabled:opacity-50 disabled:pointer-events-none"
            >
              {saving && <Loader2 size={12} className="animate-spin" />}
              {t('save')}
            </button>
            <button
              onClick={() => setEditing(false)}
              className="px-3 py-1.5 rounded-lg text-[11px] font-medium text-muted hover:text-foreground/85 transition-colors"
            >
              {t('cancel')}
            </button>
          </div>
        }
      >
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
            <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldDescription')}</label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
            />
          </div>
          <div className="grid grid-cols-[auto_1fr_1fr] items-end gap-2">
            <AgentAvatar agent={{ id: agent.id, name: form.name, avatar: form.avatar || undefined, color: form.color || undefined }} size={36} />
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
                title={models.find((m) => m.value === form.model)?.description}
                className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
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
                title={efforts.find((e) => e.value === form.effort)?.description}
                className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
              >
                {efforts.map((e) => (
                  <option key={e.value} value={e.value} title={e.description}>{e.displayName}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Persona — editable (PRP 13: vive en agent_fleet_config, ya no en un archivo) */}
          <div>
            <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldPersona')}</label>
            <textarea
              value={form.persona}
              onChange={(e) => setForm((f) => ({ ...f, persona: e.target.value }))}
              placeholder={t('personaPlaceholder')}
              rows={5}
              className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 font-mono leading-relaxed focus:outline-none focus:ring-1 focus:ring-primary/50"
            />
          </div>

          {/* Tools */}
          <div>
            <label className="flex items-center gap-2 text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">
              <input
                type="checkbox"
                checked={form.unrestricted}
                onChange={(e) => setForm((f) => ({ ...f, unrestricted: e.target.checked }))}
              />
              {t('fieldUnrestricted')}
            </label>
            {!form.unrestricted && (
              <div className="mt-1.5 grid grid-cols-2 gap-1">
                {capabilities.tools.map((tool) => (
                  <label key={tool} className="flex items-center gap-1.5 text-[11px] text-foreground/75">
                    <input
                      type="checkbox"
                      checked={form.tools.includes(tool)}
                      onChange={() => setForm((f) => ({ ...f, tools: toggleInArray(f.tools, tool) }))}
                    />
                    {tool}
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Skills */}
          {capabilities.skills.length > 0 && (
            <div>
              <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldSkills')}</label>
              <div className="mt-1.5 grid grid-cols-2 gap-1">
                {capabilities.skills.map((skill) => (
                  <label key={skill} className="flex items-center gap-1.5 text-[11px] text-foreground/75">
                    <input
                      type="checkbox"
                      checked={form.skills.includes(skill)}
                      onChange={() => setForm((f) => ({ ...f, skills: toggleInArray(f.skills, skill) }))}
                    />
                    {skill}
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Delegation */}
          {otherAgentIds.length > 0 && (
            <div>
              <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldDelegation')}</label>
              <div className="mt-1.5 grid grid-cols-2 gap-1">
                {otherAgentIds.map((id) => (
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

          {/* Visible to roles */}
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

          {saveError && <p className="text-[11px] text-red-400/80">{saveError}</p>}
      </Modal>

      {/* Effective tools (read-only preview) */}
      <div className="flex flex-wrap gap-1 pt-1">
        {agent.effectiveAllowedTools.map((tool) => (
          <span key={tool} className="text-[10px] px-1.5 py-0.5 rounded-full bg-card-hover text-muted/80 font-mono">
            {tool.replace('mcp__business-os__', '')}
          </span>
        ))}
      </div>

      {/* Persona — read-only quick preview (edit it via "Editar" above) */}
      {showPersona && !editing && (
        <div className="space-y-1.5 pt-1 border-t border-blue-400/10">
          <div className="text-[11px] text-muted bg-card/60 rounded-lg p-3 font-mono break-words whitespace-pre-wrap max-h-80 overflow-y-auto leading-relaxed">
            {agent.persona || t('personaPlaceholder')}
          </div>
        </div>
      )}
    </div>
  )
}
