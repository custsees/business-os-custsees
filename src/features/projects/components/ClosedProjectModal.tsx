'use client'
import { useMemo, useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { Loader2, RotateCw } from 'lucide-react'
import { Modal } from '@/shared/components/Modal'
import { useToast } from '@/shared/components/toast'
import { useTasksStore } from '@/shared/stores/tasks-store'
import type { Locale } from '@/i18n/config'
import { LOCALE_TAG } from '@/i18n/config'
import type { ProjectWithCount, useProjects } from '../hooks/useProjects'

type ProjectsApi = ReturnType<typeof useProjects>

const DAY_MS = 86_400_000

function daysBetween(a: string | null, b: string | null): number | null {
  if (!a || !b) return null
  return Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / DAY_MS))
}

interface ClosedProjectModalProps {
  open: boolean
  onClose: () => void
  project: ProjectWithCount
  onReopen: ProjectsApi['reopen']
}

export function ClosedProjectModal({ open, onClose, project, onReopen }: ClosedProjectModalProps) {
  const t = useTranslations('tasks.projects')
  const locale = useLocale() as Locale
  const toast = useToast()
  const allTasks = useTasksStore((s) => s.tasks)
  const [saving, setSaving] = useState(false)

  const tasks = useMemo(() => allTasks.filter((task) => task.project_id === project.id), [allTasks, project.id])

  const done = tasks.filter((task) => task.status === 'done')
  const stillOpen = tasks.filter((task) => task.status !== 'done' && task.status !== 'archived')
  const total = tasks.length
  const completionRate = total > 0 ? Math.round((done.length / total) * 100) : 0
  const daysOpen = daysBetween(project.created_at, project.closed_at)

  const avgDaysPerTask = useMemo(() => {
    const durations = done
      .map((task) => daysBetween(task.created_at, task.completed_at))
      .filter((d): d is number => d !== null)
    if (durations.length === 0) return null
    return Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
  }, [done])

  const fmtDate = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString(LOCALE_TAG[locale], { month: 'short', day: 'numeric' }) : ''

  const handleReopen = async () => {
    setSaving(true)
    const result = await onReopen(project.id)
    setSaving(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success(t('toastReopened'))
    onClose()
  }

  const metrics = [
    { label: t('metricDaysOpen'), value: daysOpen ?? '—' },
    { label: t('metricTotal'), value: total },
    { label: t('metricCompletion'), value: `${completionRate}%` },
    { label: t('metricAvgDays'), value: avgDaysPerTask ?? '—' },
  ]

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('closedTitle', { name: project.name })}
      footer={
        <div className="flex items-center gap-2">
          <button
            onClick={handleReopen}
            disabled={saving}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium bg-primary/15 text-primary hover:bg-primary/20 transition-colors disabled:opacity-50 disabled:pointer-events-none"
          >
            {saving ? <Loader2 size={12} className="animate-spin" /> : <RotateCw size={12} />}
            {t('reopen')}
          </button>
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-[11px] font-medium text-muted hover:text-foreground/85 transition-colors"
          >
            {t('cancel')}
          </button>
        </div>
      }
    >
      <div className="flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: project.color }} />
        <p className="text-[11px] text-muted/70">{t('closedOn', { date: fmtDate(project.closed_at) })}</p>
      </div>

      {/* Metrics grid */}
      <div className="grid grid-cols-2 gap-2">
        {metrics.map((m) => (
          <div key={m.label} className="bg-card/60 rounded-lg p-2.5">
            <p className="text-lg font-semibold text-foreground/85">{m.value}</p>
            <p className="text-[10px] text-muted/70 uppercase tracking-wider">{m.label}</p>
          </div>
        ))}
      </div>

      {done.length > 0 && (
        <div className="space-y-1 pt-1">
          <p className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('doneList')}</p>
          <div className="space-y-1 max-h-40 overflow-y-auto">
            {done.map((task) => (
              <div key={task.id} className="flex items-center gap-2 text-[11px]">
                <span className="flex-1 min-w-0 text-foreground/75 truncate">{task.title}</span>
                <span className="text-muted/60 shrink-0">{fmtDate(task.completed_at)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {stillOpen.length > 0 && (
        <div className="space-y-1 pt-1">
          <p className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('stillOpenList')}</p>
          <div className="space-y-1 max-h-32 overflow-y-auto">
            {stillOpen.map((task) => (
              <p key={task.id} className="text-[11px] text-foreground/75 truncate">{task.title}</p>
            ))}
          </div>
        </div>
      )}
    </Modal>
  )
}
