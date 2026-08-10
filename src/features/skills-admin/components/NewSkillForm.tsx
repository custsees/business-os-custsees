'use client'
import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Loader2 } from 'lucide-react'
import type { ConnectedActionOption, CustomSkillInput } from '../types'
import { Modal } from '@/shared/components/Modal'
import { useToast } from '@/shared/components/toast'
import { ConnectedActionsPicker } from '@/features/custom-actions/components'

interface NewSkillFormProps {
  availableTools: string[]
  availableActions: ConnectedActionOption[]
  existingCategories: string[]
  initialValues?: CustomSkillInput
  onCreate: (payload: CustomSkillInput) => Promise<{ ok: boolean; error?: string; reloadPending?: boolean }>
  onDone: () => void
}

function toggleInArray(arr: string[], value: string): string[] {
  return arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value]
}

export function NewSkillForm({ availableTools, availableActions, existingCategories, initialValues, onCreate, onDone }: NewSkillFormProps) {
  const t = useTranslations('capabilities.skills')
  const toast = useToast()

  const [form, setForm] = useState<CustomSkillInput>(initialValues ?? {
    id: '',
    name: '',
    description: '',
    category: '',
    tools: [],
    prompt: '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const idValid = /^[a-z0-9-]+$/.test(form.id)

  const handleCreate = async () => {
    setSaving(true)
    setError(null)
    const result = await onCreate({
      id: form.id,
      name: form.name,
      description: form.description || undefined,
      category: form.category || undefined,
      tools: form.tools,
      prompt: form.prompt,
    })
    setSaving(false)
    if (!result.ok) {
      setError(result.error ?? 'Error creando la habilidad')
      return
    }
    toast.success(t('toastCreated') ?? 'Habilidad creada')
    if (result.reloadPending) toast.error(t('toastReloadPending'))
    onDone()
  }

  return (
    <Modal
      open
      onClose={onDone}
      title={initialValues ? t('customizeSkillTitle') : t('newSkillTitle')}
      footer={
        <div className="flex items-center gap-2">
          <button
            onClick={handleCreate}
            disabled={saving || !form.name.trim() || !idValid}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium bg-primary/15 text-primary hover:bg-primary/20 transition-colors disabled:opacity-50 disabled:pointer-events-none"
          >
            {saving && <Loader2 size={12} className="animate-spin" />}
            {t('create') ?? 'Crear'}
          </button>
          <button
            onClick={onDone}
            className="px-3 py-1.5 rounded-lg text-[11px] font-medium text-muted hover:text-foreground/85 transition-colors"
          >
            {t('cancel') ?? 'Cancelar'}
          </button>
        </div>
      }
    >
      <p className="text-[10px] text-muted/70">{initialValues ? t('customizeSkillHint') : t('newSkillHint')}</p>

      {error && <p className="text-[11px] text-red-400/80">{error}</p>}

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldName') ?? 'Nombre'}</label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
          />
        </div>
        <div>
          <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldId') ?? 'ID / Slug'}</label>
          <input
            type="text"
            value={form.id}
            onChange={(e) => setForm((f) => ({ ...f, id: e.target.value.toLowerCase() }))}
            placeholder="my-custom-skill"
            className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 font-mono focus:outline-none focus:ring-1 focus:ring-primary/50"
          />
          {form.id.length > 0 && !idValid && (
            <p className="text-[9.5px] text-red-400/70 mt-0.5">{t('fieldIdHint') ?? 'Solo minúsculas, números y guiones'}</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldDescription') ?? 'Descripción'}</label>
          <input
            type="text"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
          />
        </div>
        <div>
          <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldCategory') ?? 'Categoría'}</label>
          <input
            type="text"
            list="category-suggestions"
            value={form.category}
            onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
            placeholder="general"
            className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
          />
          <datalist id="category-suggestions">
            {existingCategories.map((cat) => (
              <option key={cat} value={cat} />
            ))}
          </datalist>
        </div>
      </div>

      <div>
        <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldPrompt') ?? 'Guía del Agente (SKILL.md)'}</label>
        <textarea
          value={form.prompt}
          onChange={(e) => setForm((f) => ({ ...f, prompt: e.target.value }))}
          placeholder={t('promptPlaceholder') ?? 'Instrucciones del prompt para el agente...'}
          rows={5}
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
                  checked={form.tools.includes(tool)}
                  onChange={() => setForm((f) => ({ ...f, tools: toggleInArray(f.tools, tool) }))}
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
          <ConnectedActionsPicker actions={availableActions} selectedIds={form.tools.filter((id) => availableActions.some((action) => action.id === id))} onChange={(actionIds) => setForm((current) => ({ ...current, tools: [...current.tools.filter((id) => !availableActions.some((action) => action.id === id)), ...actionIds] }))} />
        </div>
      )}
    </Modal>
  )
}
