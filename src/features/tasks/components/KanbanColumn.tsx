'use client'
import { useState } from 'react'
import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { useTranslations } from 'next-intl'
import { Plus, Loader2 } from 'lucide-react'
import { TaskCard } from './TaskCard'
import { STATUS_CONFIG } from '../utils/priority'
import { useFiltersStore } from '@/shared/stores/filters-store'
import { useToast } from '@/shared/components/toast'
import type { TaskStatus, TaskWithAssignees } from '@/types/database'

// Reuses the same tasks.status.* keys as priority.ts's STATUS_CONFIG (duplicated
// on purpose for this pass — see the i18n PRP-02 plan's judgment call on
// duplicate label maps; not consolidated here).
const STATUS_LABEL_KEY: Record<TaskStatus, string> = {
  backlog: STATUS_CONFIG.backlog.label,
  todo: STATUS_CONFIG.todo.label,
  in_progress: STATUS_CONFIG.in_progress.label,
  done: STATUS_CONFIG.done.label,
  archived: STATUS_CONFIG.archived.label,
}

// Dot semántico por estado (Linear-style): el color cuenta la historia de la columna
const STATUS_DOT: Record<TaskStatus, string> = {
  backlog: 'bg-muted/50',
  todo: 'bg-accent-purple shadow-[0_0_8px_rgba(139,92,246,0.6)]',
  in_progress: 'bg-gold shadow-[0_0_8px_rgba(255,145,1,0.6)]',
  done: 'bg-success shadow-[0_0_8px_rgba(34,197,94,0.5)]',
  archived: 'bg-muted/30',
}

interface KanbanColumnProps {
  status: TaskStatus
  tasks: TaskWithAssignees[]
}

export function KanbanColumn({ status, tasks }: KanbanColumnProps) {
  const t = useTranslations('tasks')
  const tp = useTranslations('tasks.projects')
  const tCommon = useTranslations('common')
  const toast = useToast()
  // Quick-add preselects the active project chip (if any) so a task created on
  // the board lands in the project you're already looking at.
  const activeProjectId = useFiltersStore((s) => s.filters.projectId)
  const { setNodeRef, isOver } = useDroppable({
    id: status,
    data: { type: 'column', status },
  })

  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [creating, setCreating] = useState(false)

  const submitQuickAdd = async () => {
    const trimmed = title.trim()
    if (!trimmed || creating) return
    setCreating(true)
    try {
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: trimmed, status, project_id: activeProjectId ?? null }),
      })
      if (res.ok) {
        // The board's realtime INSERT subscription hydrates the new card.
        toast.success(tp('toastTaskCreated'))
        setTitle('')
      } else {
        const json = await res.json().catch(() => ({})) as { error?: string }
        toast.error(json.error ?? tCommon('toast.saveFailed'))
      }
    } catch {
      toast.error(tCommon('toast.saveFailed'))
    } finally {
      setCreating(false)
    }
  }

  const taskIds = tasks.map((t) => t.id)

  return (
    <div
      ref={setNodeRef}
      className={`
        solid-card flex-shrink-0 w-72 flex flex-col overflow-hidden
        transition-all duration-200
        ${isOver ? '!border-border-accent !shadow-depth-hover' : ''}
      `}
    >
      {/* Specular rim */}
      <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/15 to-transparent rounded-t-2xl" />

      {/* Column Header */}
      <div className="relative px-3 pt-3 pb-2 border-b border-border-subtle">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className={`size-1.5 rounded-full shrink-0 ${STATUS_DOT[status]}`} aria-hidden />
            <h3 className="text-xs font-bold uppercase tracking-widest text-muted">
              {t(`status.${STATUS_LABEL_KEY[status]}`)}
            </h3>
            <span className="text-[10px] font-medium text-muted/80 bg-card-hover px-2 py-0.5 rounded-full min-w-[24px] text-center tabular-nums">
              {tasks.length}
            </span>
          </div>
          <button
            onClick={() => setAdding((v) => !v)}
            className="text-muted/60 hover:text-primary transition-colors"
            aria-label={tp('quickAdd')}
            title={tp('quickAdd')}
          >
            <Plus size={14} />
          </button>
        </div>
      </div>

      {/* Task List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-2 min-h-0">
        {adding && (
          <div className="flex items-center gap-1.5 px-0.5">
            <input
              autoFocus
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitQuickAdd()
                if (e.key === 'Escape') { setAdding(false); setTitle('') }
              }}
              placeholder={tp('quickAddPlaceholder')}
              className="flex-1 min-w-0 text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
            />
            <button
              onClick={submitQuickAdd}
              disabled={creating || !title.trim()}
              className="shrink-0 p-1.5 rounded-lg bg-primary/15 text-primary hover:bg-primary/20 transition-colors disabled:opacity-50 disabled:pointer-events-none"
              aria-label={tp('quickAdd')}
            >
              {creating ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />}
            </button>
          </div>
        )}
        <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
          {tasks.length > 0 ? (
            tasks.map((task) => <TaskCard key={task.id} task={task} />)
          ) : (
            <div className={`flex items-center justify-center h-20 m-1 rounded-xl border border-dashed transition-colors duration-200 ${isOver ? 'border-border-accent bg-primary/5' : 'border-border-subtle'}`}>
              <p className="text-xs text-muted/60">{isOver ? t('dropHere') : t('noTasks')}</p>
            </div>
          )}
        </SortableContext>
      </div>
    </div>
  )
}
