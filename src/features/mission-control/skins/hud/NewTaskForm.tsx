'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Modal } from '@/shared/components/Modal'
import type { NewTaskInput } from '../../types'

export function NewTaskForm({
  open,
  onClose,
  onCreate,
}: {
  open: boolean
  onClose: () => void
  onCreate: (input: NewTaskInput) => void
}) {
  const t = useTranslations('missionControl.new')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [dueAt, setDueAt] = useState('')

  const reset = () => {
    setTitle('')
    setDescription('')
    setDueAt('')
  }

  const handleClose = () => {
    reset()
    onClose()
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    onCreate({
      title,
      description: description.trim() || undefined,
      dueAt: dueAt ? new Date(dueAt).toISOString() : undefined,
    })
    reset()
    onClose()
  }

  return (
    <Modal open={open} onClose={handleClose} title={t('title')}>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor="mc-new-title" className="text-[11px] text-muted">{t('titleLabel')}</label>
          <input
            id="mc-new-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-0.5 w-full rounded-lg border border-border-subtle bg-card px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-border-accent"
          />
        </div>
        <div>
          <label htmlFor="mc-new-description" className="text-[11px] text-muted">{t('descriptionLabel')}</label>
          <textarea
            id="mc-new-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className="mt-0.5 w-full rounded-lg border border-border-subtle bg-card px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-border-accent"
          />
        </div>
        <div>
          <label htmlFor="mc-new-due" className="text-[11px] text-muted">{t('dueLabel')}</label>
          <input
            id="mc-new-due"
            type="datetime-local"
            value={dueAt}
            onChange={(e) => setDueAt(e.target.value)}
            className="mt-0.5 w-full rounded-lg border border-border-subtle bg-card px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-border-accent"
          />
        </div>
        <div className="flex items-center justify-end gap-2 pt-1">
          <button type="button" onClick={handleClose} className="nav-item text-xs">{t('cancel')}</button>
          <button type="submit" className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-white hover:bg-primary-hover">
            {t('submit')}
          </button>
        </div>
      </form>
    </Modal>
  )
}
