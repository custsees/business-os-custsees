'use client'

import { useEffect, useMemo, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import {
  DndContext,
  DragOverlay,
  closestCenter,
  useDraggable,
  useDroppable,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core'
import { Plus } from 'lucide-react'
import { DemoBadge } from '@/shared/components/DemoBadge'
import { DemoModeHint } from '@/shared/components/DemoModeHint'
import { useDemoBoardStore } from './store'
import { demoProjects, type DemoProject, type DemoTask, type DemoTaskStatus } from './data'
import { DemoTaskDetailModal, DemoNewTaskModal } from './DemoTaskModal'
import type { Locale } from '@/i18n/config'

const COLUMNS: DemoTaskStatus[] = ['backlog', 'todo', 'in_progress', 'done']
const STATUS_I18N_KEY: Record<DemoTaskStatus, string> = {
  backlog: 'backlog',
  todo: 'todo',
  in_progress: 'inProgress',
  done: 'done',
}

function projectFor(projects: DemoProject[], projectId: string | null): DemoProject | null {
  return projectId ? projects.find((p) => p.id === projectId) ?? null : null
}

function DemoTaskCardView({ task, project, overdue }: { task: DemoTask; project: DemoProject | null; overdue: boolean }) {
  return (
    <div className="solid-card flex flex-col gap-1.5 p-3 text-left">
      <p className="text-sm font-medium leading-snug">{task.title}</p>
      {(project || task.dueAt) && (
        <div className="flex items-center gap-2 text-[11px] text-muted">
          {project && (
            <span className="inline-flex items-center gap-1">
              <span className="size-1.5 shrink-0 rounded-full" style={{ background: project.color }} aria-hidden="true" />
              {project.name}
            </span>
          )}
          {task.dueAt && (
            <span className={overdue ? 'text-error' : undefined}>
              {new Date(task.dueAt).toLocaleDateString()}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

function DraggableTaskCard({ task, project, overdue, onClick }: { task: DemoTask; project: DemoProject | null; overdue: boolean; onClick: () => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: task.id })
  return (
    <button
      type="button"
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onClick={onClick}
      className="block w-full text-left"
      style={{
        opacity: isDragging ? 0.4 : 1,
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
      }}
    >
      <DemoTaskCardView task={task} project={project} overdue={overdue} />
    </button>
  )
}

function DemoColumn({ status, tasks, projects, onSelectTask }: {
  status: DemoTaskStatus
  tasks: DemoTask[]
  projects: DemoProject[]
  onSelectTask: (id: string) => void
}) {
  const t = useTranslations('tasks')
  const ts = useTranslations('tasks.status')
  const { setNodeRef, isOver } = useDroppable({ id: status })

  return (
    <div
      ref={setNodeRef}
      className={`flex min-h-[200px] w-full flex-col gap-2 rounded-xl border border-border-subtle p-2.5 transition-colors ${isOver ? 'bg-primary/5 border-primary/30' : 'bg-card/40'}`}
    >
      <div className="flex items-center justify-between px-0.5 py-1">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">{ts(STATUS_I18N_KEY[status])}</h3>
        <span className="text-[11px] text-muted/70">{tasks.length}</span>
      </div>
      {tasks.length === 0 ? (
        <p className="px-1 text-xs italic text-muted/60">{t('noTasks')}</p>
      ) : (
        tasks.map((task) => (
          <DraggableTaskCard
            key={task.id}
            task={task}
            project={projectFor(projects, task.projectId)}
            overdue={Boolean(task.dueAt && new Date(task.dueAt) < new Date())}
            onClick={() => onSelectTask(task.id)}
          />
        ))
      )}
    </div>
  )
}

/**
 * The demo board (demo-mode epic, PRP 04) — a self-contained Kanban tree
 * that never imports `useTasksStore`, `useTasks`, `useProjectsStore`,
 * `useProjects`, a Supabase client, or an `/api/tasks`/`/api/projects`
 * route. That is the structural half of this PRP's safety guarantee: a
 * demo drag/edit/create/delete cannot reach the real database, because
 * this tree has no capability to reach it at all — see `store.ts`'s header
 * comment for the other half (the store's own actions).
 *
 * Rendered by `/board`'s `page.tsx` in place of the real `KanbanBoard`/
 * `ListView` tree while demo mode is on — never alongside it.
 */
export function DemoBoard() {
  const t = useTranslations('tasks')
  const locale = useLocale() as Locale
  const tasks = useDemoBoardStore((s) => s.tasks)
  const hasHydrated = useDemoBoardStore((s) => s.hasHydrated)
  const hydrateIfEmpty = useDemoBoardStore((s) => s.hydrateIfEmpty)

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)
  const [newTaskOpen, setNewTaskOpen] = useState(false)
  const [activeId, setActiveId] = useState<string | null>(null)

  useEffect(() => {
    if (hasHydrated) hydrateIfEmpty(locale)
  }, [hasHydrated, hydrateIfEmpty, locale])

  const projects = useMemo(() => demoProjects(locale), [locale])
  const updateStatus = useDemoBoardStore((s) => s.updateStatus)

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const workingTasks = hasHydrated ? tasks : []
  const byColumn = useMemo(() => {
    const map = new Map<DemoTaskStatus, DemoTask[]>(COLUMNS.map((c) => [c, []]))
    for (const task of workingTasks) map.get(task.status)?.push(task)
    return map
  }, [workingTasks])

  const selectedTask = workingTasks.find((t) => t.id === selectedTaskId) ?? null
  const activeTask = workingTasks.find((t) => t.id === activeId) ?? null

  const handleDragStart = (event: DragStartEvent) => setActiveId(event.active.id as string)
  const handleDragEnd = (event: DragEndEvent) => {
    setActiveId(null)
    const { active, over } = event
    if (!over) return
    const newStatus = over.id as DemoTaskStatus
    if (!COLUMNS.includes(newStatus)) return
    const task = workingTasks.find((tk) => tk.id === active.id)
    if (!task || task.status === newStatus) return
    updateStatus(task.id, newStatus)
  }

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <DemoBadge />
        <button
          type="button"
          onClick={() => setNewTaskOpen(true)}
          className="nav-item ml-auto flex items-center gap-1.5 px-3 py-1.5 text-xs"
        >
          <Plus className="size-3.5" /> {t('demo.newTask')}
        </button>
      </div>
      <DemoModeHint className="text-xs text-muted" />

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
        <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto sm:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map((status) => (
            <DemoColumn
              key={status}
              status={status}
              tasks={byColumn.get(status) ?? []}
              projects={projects}
              onSelectTask={setSelectedTaskId}
            />
          ))}
        </div>
        <DragOverlay>
          {activeTask ? <DemoTaskCardView task={activeTask} project={projectFor(projects, activeTask.projectId)} overdue={false} /> : null}
        </DragOverlay>
      </DndContext>

      <DemoTaskDetailModal task={selectedTask} projects={projects} onClose={() => setSelectedTaskId(null)} />
      <DemoNewTaskModal open={newTaskOpen} projects={projects} onClose={() => setNewTaskOpen(false)} />
    </div>
  )
}
