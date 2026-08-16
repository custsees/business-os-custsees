'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { Plus, Palette } from 'lucide-react'
import { DayAtAGlance } from './DayAtAGlance'
import { TaskBoard } from './TaskBoard'
import { RealBoardTasks } from './RealBoardTasks'
import { TaskDetailPanel } from './TaskDetailPanel'
import { NewTaskForm } from './NewTaskForm'
import { SourceFilterChips } from './SourceFilterChips'
import { RefreshResetControls } from './RefreshResetControls'
import { SummaryRail } from './SummaryRail'
import { SkinSwitch } from './SkinSwitch'
import { useMissionControlStore } from '../../stores/mission-control-store'
import { useSourceFilter } from '../../hooks/useSourceFilter'
import type { MissionControlSkinId } from '../registry'
import { useDemoMode } from '@/shared/hooks/useDemoMode'
import { DemoBadge } from '@/shared/components/DemoBadge'
import { DemoModeHint } from '@/shared/components/DemoModeHint'
import { useAuth } from '@/hooks/useAuth'
import { useTasks } from '@/features/tasks/hooks/useTasks'

import './skin.css'

/**
 * Paper skin's shell (mission-control-skins epic, PRP 02) — the moodboard
 * concept read literally. Same data path, same store, same selectors as
 * every other skin; only the masthead layout, materials, and irregular
 * bento are unique to this tree.
 *
 * The live clock is genuinely live (a real `setInterval`, not fixture
 * time), but starts `null` and only fills in inside a mount effect — the
 * server has no reliable notion of "now" for a client's local clock, so
 * rendering a real value during SSR risks a hydration mismatch. This
 * mirrors `mission-control-store.ts`'s own `hasHydrated` pattern.
 *
 * Demo mode (demo-mode epic, PRP 02): the fixture board, rail, filters and
 * "New task" affordance only render while `demo` is on — off is this app's
 * new default, and the store itself is untouched so turning demo back on
 * restores whatever the user had, per the epic's reset contract.
 * `RealBoardTasks` always renders; with demo off it becomes the page's only
 * real content. The `demoOff` explainer block (title + body + demo hint)
 * only renders when there's genuinely nothing below it — with real
 * in-progress tasks to show, that block would just be redundant preamble
 * sitting above real content, so it collapses to a single discreet
 * `DemoModeHint` line instead (still pointing at Settings → Demo, just not
 * announcing an "empty" page that isn't actually empty).
 */
export function MissionControlShell({ skin }: { skin: MissionControlSkinId }) {
  const t = useTranslations('missionControl')
  const tSkin = useTranslations('settings.missionControlSkin')
  const locale = useLocale()
  const { demo } = useDemoMode()
  const { profile } = useAuth()
  const firstName = profile?.full_name ? ` ${profile.full_name.split(' ')[0]}` : ''
  const { tasks: realTasks } = useTasks()
  const hasRealTasks = realTasks.some((task) => task.status === 'in_progress')
  const tasks = useMissionControlStore((s) => s.tasks)
  const hasHydrated = useMissionControlStore((s) => s.hasHydrated)
  const addTask = useMissionControlStore((s) => s.addTask)
  const updateStatus = useMissionControlStore((s) => s.updateStatus)
  const { source } = useSourceFilter()

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)
  const [newTaskOpen, setNewTaskOpen] = useState(false)
  const [now, setNow] = useState<Date | null>(null)

  useEffect(() => {
    setNow(new Date())
    const id = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(id)
  }, [])

  const workingTasks = hasHydrated && demo ? tasks : []
  const filteredTasks = source ? workingTasks.filter((task) => task.source === source) : workingTasks
  const selectedTask = workingTasks.find((task) => task.id === selectedTaskId) ?? null

  return (
    <div className="mc-scene h-full overflow-y-auto scrollbar-thin scrollbar-thumb-border/80 scrollbar-track-transparent">
      <div className="mc-wrap">
        <div className="mc-masthead mc-settle" style={{ '--mc-d': '0ms' } as CSSProperties}>
          <div>
            <div className="mc-kicker" style={{ textTransform: 'uppercase' }}>
              <span className="mc-orb" aria-hidden="true" />
              {t('title')}
            </div>
            <h1 className="mc-display">{t('greeting', { name: firstName })}</h1>
            <p className="mc-standfirst">{t('subtitle')}</p>
            {demo && (
              <p className="mc-standfirst flex flex-wrap items-center gap-2">
                {t('fixtureNotice')}
                <DemoBadge />
              </p>
            )}
          </div>
          <div className="mc-stamp">
            <div className="mc-skin-corner">
              <span className="mc-skin-hint" tabIndex={0} aria-label={tSkin('subtitle')}>
                <Palette aria-hidden="true" />
                <span className="mc-skin-tooltip" role="tooltip">{tSkin('subtitle')}</span>
              </span>
              <SkinSwitch skin={skin} />
            </div>
            <div className="mc-stamp-time mc-num">
              {now ? now.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' }) : '—:—'}
            </div>
            <div className="mc-stamp-date">
              {now ? now.toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric' }) : ''}
            </div>
          </div>
        </div>

        {demo ? (
          <>
            <SummaryRail tasks={workingTasks} source={source} />

            <div className="mc-head-tools mc-settle" style={{ '--mc-d': '120ms' } as CSSProperties}>
              <RefreshResetControls />
            </div>

            <DayAtAGlance tasks={workingTasks} source={source} />

            <div className="mc-halftone mc-settle" style={{ '--mc-d': '420ms' } as CSSProperties} aria-hidden="true" />

            <div className="mc-sec mc-settle" style={{ '--mc-d': '440ms' } as CSSProperties}>
              <h2 className="mc-sec-title">{t('board.title')}</h2>
              <button type="button" onClick={() => setNewTaskOpen(true)} className="mc-press mc-press-primary">
                <Plus className="size-3.5" /> {t('new.button')}
              </button>
            </div>

            <SourceFilterChips />
            <TaskBoard tasks={filteredTasks} onSelectTask={setSelectedTaskId} />
          </>
        ) : hasRealTasks ? (
          <DemoModeHint className="mc-standfirst mc-settle" />
        ) : (
          <div className="mc-demo-off mc-settle" style={{ '--mc-d': '120ms' } as CSSProperties}>
            <h2 className="mc-sec-title">{t('demoOff.title')}</h2>
            <p className="mc-standfirst">{t('demoOff.body')}</p>
            <DemoModeHint className="mc-standfirst" />
          </div>
        )}

        <RealBoardTasks />
      </div>

      <TaskDetailPanel task={selectedTask} onClose={() => setSelectedTaskId(null)} onStatusChange={updateStatus} />
      <NewTaskForm open={newTaskOpen} onClose={() => setNewTaskOpen(false)} onCreate={addTask} />
    </div>
  )
}
