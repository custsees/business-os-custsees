'use client'
import { useEffect, useRef } from 'react'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { KanbanBoard, ListView } from '@/features/tasks/components'
import { ProjectRail } from '@/features/projects/components'
import { useTasks } from '@/features/tasks/hooks/useTasks'
import { useLayoutStore } from '@/shared/stores/layout-store'
import { useFiltersStore, type DueHorizon } from '@/shared/stores/filters-store'
import { useTasksStore } from '@/shared/stores/tasks-store'
import { useAuth } from '@/hooks/useAuth'
import { LayoutGrid, List } from 'lucide-react'
import { useDemoMode } from '@/shared/hooks/useDemoMode'
import { DemoBoard } from '@/features/tasks/demo/DemoBoard'

// `label` holds a suffix into tasks.board.horizons.* (not literal text).
const HORIZONS: { key: string; h: DueHorizon; label: string }[] = [
  { key: 'd', h: 'today', label: 'day' },
  { key: 'w', h: 'week', label: 'week' },
  { key: 'm', h: 'month', label: 'month' },
]

// Demo mode (demo-mode epic, PRP 04): a bare top-level branch, not a check
// inside `RealBoardShell`. `useTasks()` and every other real-board hook
// below (query-param task/project selection, realtime subscriptions) is
// specific to real data and must never even MOUNT while demo is on — this
// is what keeps `DemoBoard` (its own tree, its own store) structurally
// unable to touch the real database, rather than merely guarded call by
// call. See `features/tasks/demo/store.ts`'s header comment for the rest
// of this PRP's safety argument.
export default function BoardPage() {
  const { demo } = useDemoMode()
  return demo ? <DemoBoard /> : <RealBoardShell />
}

function RealBoardShell() {
  const t = useTranslations('tasks.board')
  const searchParams = useSearchParams()
  useTasks()
  const selectedView = useLayoutStore((s) => s.selectedView)
  const setSelectedView = useLayoutStore((s) => s.setSelectedView)
  const { profile, isOwner, loading } = useAuth()
  const setFilter = useFiltersStore((s) => s.setFilter)
  const dueHorizon = useFiltersStore((s) => s.filters.dueHorizon)
  const selectTask = useTasksStore((s) => s.selectTask)
  const tasks = useTasksStore((s) => s.tasks)
  const didAutoFilter = useRef(false)

  // Open task from ?task=ID query param (e.g. from push notification click)
  useEffect(() => {
    const taskId = searchParams.get('task')
    if (taskId && tasks.length > 0) {
      selectTask(taskId)
      window.history.replaceState({}, '', '/board')
    }
  }, [searchParams, tasks, selectTask])

  // Filter to a project from ?project=ID (the autonomy board's "View N tasks"
  // links here). Sets the same filter the ProjectRail chips drive, so the rail
  // renders that project as the active chip and clearing it works normally.
  // Consumed once — a later manual rail change must not be undone by the stale
  // param — and the param is stripped so a refresh doesn't re-apply it.
  const didApplyProjectParam = useRef(false)
  useEffect(() => {
    if (didApplyProjectParam.current) return
    const projectId = searchParams.get('project')
    if (!projectId) return
    didApplyProjectParam.current = true
    setFilter('projectId', projectId)
    window.history.replaceState({}, '', '/board')
  }, [searchParams, setFilter])

  // Auto-filter members to their own tasks on first load
  useEffect(() => {
    if (loading || didAutoFilter.current) return
    if (!isOwner && profile?.id) {
      setFilter('assigneeId', profile.id)
      didAutoFilter.current = true
    }
  }, [loading, isOwner, profile, setFilter])

  // Lente de horizonte d/w/m (mismas teclas que el calendario, unificado).
  // d=hoy, w=semana, m=mes; misma tecla otra vez o Esc/c lo limpia.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const k = e.key.toLowerCase()
      const match = HORIZONS.find((x) => x.key === k)
      if (match) {
        e.preventDefault()
        setFilter('dueHorizon', dueHorizon === match.h ? null : match.h)
      } else if (e.key === 'Escape' || k === 'c') {
        if (dueHorizon) { e.preventDefault(); setFilter('dueHorizon', null) }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dueHorizon, setFilter])

  return (
    <div className="h-full flex flex-col">

      {/* View toggle */}
      <div className="flex items-center gap-1.5 px-4 pt-2 pb-1">
        <button
          onClick={() => setSelectedView('kanban')}
          className={`nav-item min-h-0 px-3 py-1.5 text-xs font-semibold ${selectedView === 'kanban' ? 'nav-item-active -translate-y-px' : ''}`}
        >
          <LayoutGrid size={13} strokeWidth={1.8} />
          {t('boardView')}
        </button>
        <button
          onClick={() => setSelectedView('list')}
          className={`nav-item min-h-0 px-3 py-1.5 text-xs font-semibold ${selectedView === 'list' ? 'nav-item-active -translate-y-px' : ''}`}
        >
          <List size={13} strokeWidth={1.8} />
          {t('listView')}
        </button>

        {/* Lente de horizonte d/w/m (atajos de teclado + clic) */}
        <div className="ml-auto flex items-center gap-1">
          <span className="mr-1 text-[10px] uppercase tracking-wide text-muted/50">{t('horizon')}</span>
          {HORIZONS.map(({ key, h, label }) => (
            <button
              key={h}
              onClick={() => setFilter('dueHorizon', dueHorizon === h ? null : h)}
              title={t('filterToHorizon', { horizon: t(`horizons.${label}`).toLowerCase(), key })}
              className={`nav-item min-h-0 px-2.5 py-1.5 text-xs font-semibold ${dueHorizon === h ? 'nav-item-active -translate-y-px' : ''}`}
            >
              {t(`horizons.${label}`)}
              <kbd className="ml-1 text-[9px] text-muted/50">{key}</kbd>
            </button>
          ))}
        </div>
      </div>

      {/* Project chip rail — filter the board by project (PRP 16) */}
      <div className="px-4 pt-1">
        <ProjectRail />
      </div>

      {/* View content */}
      <div className="flex-1 min-h-0">
        {selectedView === 'list' ? <ListView /> : <KanbanBoard />}
      </div>
    </div>
  )
}
