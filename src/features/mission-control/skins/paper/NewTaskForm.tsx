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
    <Modal open={open} onClose={handleClose} title={t('title')} backdropClassName="mc-modal-backdrop" panelClassName="mc-modal-panel">
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor="mc-new-title" className="mc-field-label">{t('titleLabel')}</label>
          <input
            id="mc-new-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mc-field"
          />
        </div>
        <div>
          <label htmlFor="mc-new-description" className="mc-field-label">{t('descriptionLabel')}</label>
          <textarea
            id="mc-new-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className="mc-field"
          />
        </div>
        <div>
          <label htmlFor="mc-new-due" className="mc-field-label">{t('dueLabel')}</label>
          <input
            id="mc-new-due"
            type="datetime-local"
            value={dueAt}
            onChange={(e) => setDueAt(e.target.value)}
            className="mc-field"
          />
        </div>
        <div className="flex items-center justify-end gap-2 pt-1">
          <button type="button" onClick={handleClose} className="mc-press">{t('cancel')}</button>
          <button type="submit" className="mc-press mc-press-primary">
            {t('submit')}
          </button>
        </div>
      </form>
    </Modal>
  )
}
