'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Trash2 } from 'lucide-react'
import { Modal } from '@/shared/components/Modal'
import { useDemoBoardStore } from './store'
import type { DemoProject, DemoTask, DemoTaskStatus } from './data'

const STATUSES: DemoTaskStatus[] = ['backlog', 'todo', 'in_progress', 'done']
const STATUS_I18N_KEY: Record<DemoTaskStatus, string> = {
  backlog: 'backlog',
  todo: 'todo',
  in_progress: 'inProgress',
  done: 'done',
}

/**
 * Detail view for an existing demo task (demo-mode epic, PRP 04) — edit
 * title/description/status/project, or delete. Every mutation goes through
 * `useDemoBoardStore`'s own actions, which never reach Supabase or the
 * real `/api/tasks` route (see `store.ts`'s header comment).
 */
export function DemoTaskDetailModal({
  task,
  projects,
  onClose,
}: {
  task: DemoTask | null
  projects: DemoProject[]
  onClose: () => void
}) {
  const t = useTranslations('tasks')
  const td = useTranslations('tasks.demo')
  const ts = useTranslations('tasks.status')
  const tc = useTranslations('common')
  const updateTask = useDemoBoardStore((s) => s.updateTask)
  const updateStatus = useDemoBoardStore((s) => s.updateStatus)
  const removeTask = useDemoBoardStore((s) => s.removeTask)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')

  useEffect(() => {
    setTitle(task?.title ?? '')
    setDescription(task?.description ?? '')
  }, [task])

  if (!task) return null

  const commitTitle = () => {
    const trimmed = title.trim()
    if (trimmed && trimmed !== task.title) updateTask(task.id, { title: trimmed })
  }
  const commitDescription = () => {
    if (description !== task.description) updateTask(task.id, { description })
  }

  return (
    <Modal open onClose={onClose} title={t('board.title')}>
      <div className="flex flex-col gap-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-muted">{td('titleLabel')}</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={commitTitle}
            className="w-full rounded-lg border border-border-subtle bg-card px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-muted">{t('description')}</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={commitDescription}
            rows={3}
            className="w-full resize-none rounded-lg border border-border-subtle bg-card px-3 py-2 text-sm"
          />
        </div>
        <div className="flex gap-3">
          <div className="flex-1">
            <label className="mb-1 block text-xs font-medium text-muted">{td('statusLabel')}</label>
            <select
              value={task.status}
              onChange={(e) => updateStatus(task.id, e.target.value as DemoTaskStatus)}
              className="w-full rounded-lg border border-border-subtle bg-card px-3 py-2 text-sm"
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>{ts(STATUS_I18N_KEY[s])}</option>
              ))}
            </select>
          </div>
          <div className="flex-1">
            <label className="mb-1 block text-xs font-medium text-muted">{td('projectLabel')}</label>
            <select
              value={task.projectId ?? ''}
              onChange={(e) => updateTask(task.id, { projectId: e.target.value || null })}
              className="w-full rounded-lg border border-border-subtle bg-card px-3 py-2 text-sm"
            >
              <option value="">{td('noProject')}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
        </div>
        <button
          type="button"
          onClick={() => { removeTask(task.id); onClose() }}
          className="flex items-center justify-center gap-1.5 self-start rounded-lg border border-error/30 px-3 py-1.5 text-xs font-medium text-error hover:bg-error/10"
        >
          <Trash2 className="size-3.5" /> {td('delete')}
        </button>
        <div className="flex justify-end">
          <button type="button" onClick={onClose} className="nav-item px-3 py-1.5 text-xs">
            {tc('close')}
          </button>
        </div>
      </div>
    </Modal>
  )
}

/** "New task" form — creates directly into `useDemoBoardStore`, same
 * write-sealing guarantee as the detail modal above. */
export function DemoNewTaskModal({
  open,
  projects,
  onClose,
}: {
  open: boolean
  projects: DemoProject[]
  onClose: () => void
}) {
  const t = useTranslations('tasks')
  const td = useTranslations('tasks.demo')
  const tc = useTranslations('common')
  const addTask = useDemoBoardStore((s) => s.addTask)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [projectId, setProjectId] = useState<string>('')

  const submit = () => {
    const trimmed = title.trim()
    if (!trimmed) return
    addTask({ title: trimmed, description, projectId: projectId || null })
    setTitle('')
    setDescription('')
    setProjectId('')
    onClose()
  }

  return (
    <Modal open={open} onClose={onClose} title={td('newTask')}>
      <div className="flex flex-col gap-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-muted">{td('titleLabel')}</label>
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') submit() }}
            className="w-full rounded-lg border border-border-subtle bg-card px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-muted">{t('description')}</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className="w-full resize-none rounded-lg border border-border-subtle bg-card px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-muted">{td('projectLabel')}</label>
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="w-full rounded-lg border border-border-subtle bg-card px-3 py-2 text-sm"
          >
            <option value="">{td('noProject')}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="nav-item px-3 py-1.5 text-xs">
            {tc('cancel')}
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!title.trim()}
            className="nav-item nav-item-active px-3 py-1.5 text-xs disabled:opacity-50"
          >
            {td('create')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
