'use client'
import { useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Loader2 } from 'lucide-react'
import { Modal } from '@/shared/components/Modal'
import { useToast } from '@/shared/components/toast'
import { useTasksStore } from '@/shared/stores/tasks-store'
import type { ProjectWithCount, ProjectReassignment, useProjects } from '../hooks/useProjects'

type ProjectsApi = ReturnType<typeof useProjects>

// A task is "open" (needs reassignment before close) when it's neither done nor
// archived. Matches the open-task count rule the API uses.
function isOpen(status: string): boolean {
  return status !== 'done' && status !== 'archived'
}

interface ProjectCloseModalProps {
  open: boolean
  onClose: () => void
  project: ProjectWithCount
  activeProjects: ProjectWithCount[]
  onConfirmClose: ProjectsApi['close']
}

export function ProjectCloseModal({ open, onClose, project, activeProjects, onConfirmClose }: ProjectCloseModalProps) {
  const t = useTranslations('tasks.projects')
  const toast = useToast()
  const allTasks = useTasksStore((s) => s.tasks)

  const projectTasks = useMemo(
    () => allTasks.filter((task) => task.project_id === project.id),
    [allTasks, project.id],
  )
  const openTasks = useMemo(() => projectTasks.filter((t) => isOpen(t.status)), [projectTasks])

  const total = projectTasks.length
  const doneCount = projectTasks.filter((t) => t.status === 'done').length
  const openCount = openTasks.length

  // taskId -> destination project id (or null for "no project"). Default: keep
  // each open task where the user leaves it (null = Inbox).
  const [assignments, setAssignments] = useState<Record<string, string | null>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const otherProjects = activeProjects.filter((p) => p.id !== project.id)

  const setAll = (dest: string | null) => {
    const next: Record<string, string | null> = {}
    for (const task of openTasks) next[task.id] = dest
    setAssignments(next)
  }

  const handleConfirm = async () => {
    setSaving(true)
    setError(null)
    const reassignments: ProjectReassignment[] = openTasks.map((task) => ({
      taskId: task.id,
      projectId: task.id in assignments ? assignments[task.id] : null,
    }))
    const result = await onConfirmClose(project.id, reassignments)
    setSaving(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    toast.success(t('toastClosed'))
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('closeTitle', { name: project.name })}
      footer={
        <div className="flex items-center gap-2">
          <button
            onClick={handleConfirm}
            disabled={saving}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium bg-primary/15 text-primary hover:bg-primary/20 transition-colors disabled:opacity-50 disabled:pointer-events-none"
          >
            {saving && <Loader2 size={12} className="animate-spin" />}
            {t('confirmClose')}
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
      {/* Stats */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: t('statTotal'), value: total },
          { label: t('statDone'), value: doneCount },
          { label: t('statOpen'), value: openCount },
        ].map((stat) => (
          <div key={stat.label} className="bg-card/60 rounded-lg p-2.5 text-center">
            <p className="text-lg font-semibold text-foreground/85">{stat.value}</p>
            <p className="text-[10px] text-muted/70 uppercase tracking-wider">{stat.label}</p>
          </div>
        ))}
      </div>

      {openCount > 0 ? (
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between">
            <p className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('reassignTitle')}</p>
            <button
              onClick={() => setAll(null)}
              className="text-[10px] text-primary hover:text-primary/80 transition-colors"
            >
              {t('moveAllToInbox')}
            </button>
          </div>
          <div className="space-y-1.5 max-h-64 overflow-y-auto">
            {openTasks.map((task) => (
              <div key={task.id} className="flex items-center gap-2">
                <span className="flex-1 min-w-0 text-[11px] text-foreground/75 truncate">{task.title}</span>
                <select
                  value={(task.id in assignments ? assignments[task.id] : null) ?? ''}
                  onChange={(e) => setAssignments((prev) => ({ ...prev, [task.id]: e.target.value || null }))}
                  className="text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2 py-1 text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50 shrink-0"
                >
                  <option value="">{t('noProject')}</option>
                  {otherProjects.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <p className="text-[11px] text-muted/70 pt-1">{t('noOpenTasks')}</p>
      )}

      {error && <p className="text-[11px] text-red-400/80">{error}</p>}
    </Modal>
  )
}
