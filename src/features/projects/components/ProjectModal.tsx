'use client'
import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Check, Loader2, Trash2 } from 'lucide-react'
import { Modal } from '@/shared/components/Modal'
import { useToast } from '@/shared/components/toast'
import { PROJECT_COLORS, DEFAULT_PROJECT_COLOR } from '../palette'
import type { ProjectWithCount, useProjects } from '../hooks/useProjects'

type ProjectsApi = ReturnType<typeof useProjects>

interface ProjectModalProps {
  open: boolean
  onClose: () => void
  project: ProjectWithCount | null // null = create mode
  onCreate: ProjectsApi['create']
  onUpdate: ProjectsApi['update']
  onRemove: ProjectsApi['remove']
}

export function ProjectModal({ open, onClose, project, onCreate, onUpdate, onRemove }: ProjectModalProps) {
  const t = useTranslations('tasks.projects')
  const toast = useToast()
  const isEdit = project !== null

  const [name, setName] = useState(project?.name ?? '')
  const [color, setColor] = useState(project?.color ?? DEFAULT_PROJECT_COLOR)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Re-seed the form whenever the target project changes (the rail reuses one
  // modal instance for create + every edit).
  const [seededFor, setSeededFor] = useState<string | null | undefined>(undefined)
  const key = project?.id ?? null
  if (seededFor !== key) {
    setSeededFor(key)
    setName(project?.name ?? '')
    setColor(project?.color ?? DEFAULT_PROJECT_COLOR)
    setError(null)
  }

  const handleSave = async () => {
    if (!name.trim()) return
    setSaving(true)
    setError(null)
    const result = isEdit
      ? await onUpdate(project.id, { name: name.trim(), color })
      : await onCreate({ name: name.trim(), color })
    setSaving(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    toast.success(t('toastSaved'))
    onClose()
  }

  const handleDelete = async () => {
    if (!isEdit) return
    if (!window.confirm(t('deleteConfirm', { name: project.name }))) return
    setSaving(true)
    const result = await onRemove(project.id)
    setSaving(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    toast.success(t('toastDeleted'))
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? t('editTitle') : t('createTitle')}
      footer={
        <div className="flex items-center gap-2">
          <button
            onClick={handleSave}
            disabled={saving || !name.trim()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium bg-primary/15 text-primary hover:bg-primary/20 transition-colors disabled:opacity-50 disabled:pointer-events-none"
          >
            {saving && <Loader2 size={12} className="animate-spin" />}
            {isEdit ? t('save') : t('create')}
          </button>
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-[11px] font-medium text-muted hover:text-foreground/85 transition-colors"
          >
            {t('cancel')}
          </button>
          {isEdit && (
            <button
              onClick={handleDelete}
              disabled={saving}
              className="ml-auto flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-medium text-muted hover:text-red-400/85 transition-colors disabled:opacity-50"
            >
              <Trash2 size={12} />
              {t('delete')}
            </button>
          )}
        </div>
      }
    >
      <div>
        <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('nameLabel')}</label>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') handleSave() }}
          placeholder={t('namePlaceholder')}
          className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
        />
      </div>

      <div>
        <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('colorLabel')}</label>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {PROJECT_COLORS.map((c) => (
            <button
              key={c.hex}
              type="button"
              onClick={() => setColor(c.hex)}
              aria-label={c.token}
              className="w-7 h-7 rounded-full flex items-center justify-center transition-transform hover:scale-110"
              style={{ backgroundColor: c.hex }}
            >
              {color === c.hex && <Check size={14} className="text-white" strokeWidth={3} />}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="text-[11px] text-red-400/80">{error}</p>}
    </Modal>
  )
}
