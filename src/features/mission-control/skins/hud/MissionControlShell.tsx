'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Plus } from 'lucide-react'
import { DayAtAGlance } from './DayAtAGlance'
import { TaskBoard } from './TaskBoard'
import { RealBoardTasks } from './RealBoardTasks'
import { TaskDetailPanel } from './TaskDetailPanel'
import { NewTaskForm } from './NewTaskForm'
import { SourceFilterChips } from './SourceFilterChips'
import { RefreshResetControls } from './RefreshResetControls'
import { useMissionControlStore } from '../../stores/mission-control-store'
import { useSourceFilter } from '../../hooks/useSourceFilter'
import type { MissionControlSkinId } from '../registry'

/** `/mission-control`'s top-level shell (mission-control epic, PRP 02-03).
 * PRP 04 appends the real in-progress board tasks section after the board
 * below, and restyles this skin — the `skin` prop is accepted now (every
 * `SKIN_SHELLS` entry in `page.tsx` must share one prop signature) but
 * unused for rendering until then; it only stamps `data-skin` on the root
 * for now (mission-control-skins epic, PRP 02). */
export function MissionControlShell({ skin }: { skin: MissionControlSkinId }) {
  const t = useTranslations('missionControl')
  const tasks = useMissionControlStore((s) => s.tasks)
  const hasHydrated = useMissionControlStore((s) => s.hasHydrated)
  const addTask = useMissionControlStore((s) => s.addTask)
  const updateStatus = useMissionControlStore((s) => s.updateStatus)
  const { source } = useSourceFilter()

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)
  const [newTaskOpen, setNewTaskOpen] = useState(false)

  // Server and the FIRST client render both show the deterministic fixture
  // seed (see mission-control-store.ts's hasHydrated comment) — only after
  // that do we know whether localStorage held something different, so the
  // board waits for hasHydrated rather than risking a flash of stale data.
  const workingTasks = hasHydrated ? tasks : []
  const filteredTasks = source ? workingTasks.filter((task) => task.source === source) : workingTasks
  const selectedTask = workingTasks.find((task) => task.id === selectedTaskId) ?? null

  return (
    <div data-skin={skin} className="h-full overflow-y-auto scrollbar-thin scrollbar-thumb-border/80 scrollbar-track-transparent">
      <div className="mx-auto max-w-6xl px-4 py-6 md:px-6 md:py-8">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold tracking-[-0.01em] text-foreground">{t('title')}</h1>
            <p className="mt-1 text-sm text-muted">{t('subtitle')}</p>
            <p className="mt-1 text-[11px] text-muted/70">{t('fixtureNotice')}</p>
          </div>
          <RefreshResetControls />
        </header>

        <div className="mt-6">
          <DayAtAGlance tasks={workingTasks} source={source} />
        </div>

        <div className="mt-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-foreground">{t('board.title')}</h2>
            <button
              type="button"
              onClick={() => setNewTaskOpen(true)}
              className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-white hover:bg-primary-hover"
            >
              <Plus className="size-3.5" /> {t('new.button')}
            </button>
          </div>
          <div className="mt-2">
            <SourceFilterChips />
          </div>
          <div className="mt-3">
            <TaskBoard tasks={filteredTasks} onSelectTask={setSelectedTaskId} />
          </div>
        </div>

        <div className="mt-8">
          <RealBoardTasks />
        </div>
      </div>

      <TaskDetailPanel task={selectedTask} onClose={() => setSelectedTaskId(null)} onStatusChange={updateStatus} />
      <NewTaskForm open={newTaskOpen} onClose={() => setNewTaskOpen(false)} onCreate={addTask} />
    </div>
  )
}
