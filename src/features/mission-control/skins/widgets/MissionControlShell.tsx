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
 * Widgets skin's shell (mission-control-skins epic, PRP 03) — the owner's
 * own synthesis: Apple widget content rendered with the HUD's glowing
 * glass form. Same data path, same store, same selectors as every other
 * skin; only the masthead, materials, and widget grid are unique here.
 *
 * The live clock starts `null` and fills in inside a mount effect, same
 * reasoning as the Paper skin's shell — the server has no reliable "now"
 * for a client's local clock, so a real value during SSR risks a
 * hydration mismatch.
 *
 * Demo mode (demo-mode epic, PRP 02): the fixture task board, filters, and
 * "New task" affordance only render while `demo` is on — off is this app's
 * new default, and the store itself is untouched (still seeds/persists the
 * fixtures exactly as before) so turning demo back on restores whatever the
 * user had, per the epic's reset contract. `RealBoardTasks` always renders;
 * with demo off it becomes the page's only real content. The `demoOff`
 * explainer block (title + body + demo hint) only renders when there's
 * genuinely nothing below it — with real in-progress tasks to show, that
 * block would just be redundant preamble sitting above real content, so it
 * collapses to a single discreet `DemoModeHint` line instead (still
 * pointing at Settings → Demo, just not announcing an "empty" page that
 * isn't actually empty).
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
        <div className="mc-head-row mc-in" style={{ '--mc-d': '0ms' } as CSSProperties}>
          <div className="mc-sweep" aria-hidden="true" />
          <div>
            <div className="mc-eyebrow" style={{ textTransform: 'uppercase' }}>
              <span className="mc-live-dot" aria-hidden="true" />
              {t('title')}
            </div>
            <h1 className="mc-title">{t('greeting', { name: firstName })}</h1>
            <p className="mc-standfirst">{t('subtitle')}</p>
            {demo && (
              <p className="mc-standfirst flex flex-wrap items-center gap-2">
                {t('fixtureNotice')}
                <DemoBadge />
              </p>
            )}
          </div>
          <div className="mc-clock">
            <div className="mc-skin-corner">
              <span className="mc-skin-hint" tabIndex={0} aria-label={tSkin('subtitle')}>
                <Palette aria-hidden="true" />
                <span className="mc-skin-tooltip" role="tooltip">{tSkin('subtitle')}</span>
              </span>
              <SkinSwitch skin={skin} />
            </div>
            <div className="mc-clock-time mc-num">
              {now ? now.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' }) : '—:—'}
            </div>
            <div className="mc-clock-date">
              {now ? now.toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric' }) : ''}
            </div>
          </div>
        </div>

        {demo ? (
          <>
            <div className="mc-head-actions mc-in" style={{ '--mc-d': '60ms' } as CSSProperties}>
              <RefreshResetControls />
            </div>

            <DayAtAGlance tasks={workingTasks} source={source} />

            <div className="mc-sec mc-in" style={{ '--mc-d': '300ms' } as CSSProperties}>
              <h2 className="mc-sec-title">{t('board.title')}</h2>
              <button type="button" onClick={() => setNewTaskOpen(true)} className="mc-pill-btn">
                <Plus className="size-3.5" /> {t('new.button')}
              </button>
            </div>

            <SourceFilterChips />
            <TaskBoard tasks={filteredTasks} onSelectTask={setSelectedTaskId} />
          </>
        ) : hasRealTasks ? (
          <DemoModeHint className="mc-standfirst mc-in" />
        ) : (
          <div className="mc-demo-off mc-in" style={{ '--mc-d': '60ms' } as CSSProperties}>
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
