'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Loader2 } from 'lucide-react'
import type { useCronJobs } from '../hooks/useCronJobs'
import { Modal } from '@/shared/components/Modal'
import { useAgentFleet } from '@/features/agents-admin/hooks/useAgentFleet'

function slugify(label: string): string {
  return label
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 40) || 'job'
}

function newJobId(label: string): string {
  const hash = Math.random().toString(36).slice(2, 8)
  return `custom-${slugify(label)}-${hash}`
}

interface NewCronJobModalProps {
  onCreate: ReturnType<typeof useCronJobs>['createJob']
  onDone: () => void
}

export function NewCronJobModal({ onCreate, onDone }: NewCronJobModalProps) {
  const t = useTranslations('ops.cronJobs')
  const { agents } = useAgentFleet()
  const [label, setLabel] = useState('')
  const [schedule, setSchedule] = useState('')
  const [prompt, setPrompt] = useState('')
  const [category, setCategory] = useState('')
  const [agentId, setAgentId] = useState('')
  const [telegram, setTelegram] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const activeAgents = agents.filter((a) => a.isActive)

  const handleCreate = async () => {
    setSaving(true)
    setError(null)
    const result = await onCreate({
      id: newJobId(label),
      label,
      schedule,
      prompt,
      category: category.trim() || undefined,
      agentId: agentId || undefined,
      telegram: telegram || undefined,
    })
    setSaving(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    onDone()
  }

  return (
    <Modal
      open
      onClose={onDone}
      title={t('newJob')}
      footer={
        <div className="flex items-center gap-2">
          <button
            onClick={handleCreate}
            disabled={saving || !label.trim() || !schedule.trim() || !prompt.trim()}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            {saving && <Loader2 size={12} className="animate-spin" />}
            {t('create')}
          </button>
          <button
            onClick={onDone}
            className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-muted hover:text-foreground transition-colors"
          >
            {t('cancel')}
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('fieldLabel')}</label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={t('fieldLabelPlaceholder')}
              className="mt-1 w-full text-xs bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          <div>
            <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('fieldCategory')}</label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder={t('fieldCategoryPlaceholder')}
              className="mt-1 w-full text-xs bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
        </div>
        <div>
          <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('fieldSchedule')}</label>
          <input
            type="text"
            value={schedule}
            onChange={(e) => setSchedule(e.target.value)}
            placeholder="*/30 * * * *"
            className="mt-1 w-full text-xs font-mono bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('fieldAgent')}</label>
            <select
              value={agentId}
              onChange={(e) => setAgentId(e.target.value)}
              className="mt-1 w-full text-xs bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">{t('defaultAgent')}</option>
              {activeAgents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.id})
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end pb-1.5">
            <label className="flex items-center gap-2 text-xs text-foreground/80 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={telegram}
                onChange={(e) => setTelegram(e.target.checked)}
                className="rounded border-border-subtle"
              />
              {t('fieldTelegram')}
            </label>
          </div>
        </div>
        <div>
          <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('fieldPrompt')}</label>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={5}
            placeholder={t('fieldPromptPlaceholder')}
            className="mt-1 w-full text-xs bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground font-mono resize-y focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
        {error && <p className="text-xs text-red-400 bg-red-500/10 p-2.5 rounded-lg border border-red-500/20">{error}</p>}
      </div>
    </Modal>
  )
}
