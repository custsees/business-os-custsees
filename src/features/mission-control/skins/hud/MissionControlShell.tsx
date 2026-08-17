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
import {
  topPriorities,
  needsResponse,
  todaysSchedule,
  waitingOn,
  upcomingDeadlines,
} from '../../lib/selectors'
import { FIXTURE_SLACK_MESSAGES, FIXTURE_GMAIL_MESSAGES, FIXTURE_CALENDAR_EVENTS } from '../../data'
import { useDemoMode } from '@/shared/hooks/useDemoMode'
import { DemoBadge } from '@/shared/components/DemoBadge'
import { DemoModeHint } from '@/shared/components/DemoModeHint'
import { useAuth } from '@/hooks/useAuth'
import { useTasks } from '@/features/tasks/hooks/useTasks'

import './skin.css'

/**
 * HUD skin's shell (mission-control-skins epic, PRP 04) — the pure
 * command-centre read, closest to the app's own existing visual language
 * (see `skin.css`'s header comment for the `.cc-*` lineage). Same data
 * path, same store, same selectors as every other skin; only the hero,
 * materials, and glow accents are unique here.
 *
 * The live clock starts `null` and fills in inside a mount effect, same
 * reasoning as the other two skins — the server has no reliable "now" for
 * a client's local clock, so a real value during SSR risks a hydration
 * mismatch.
 *
 * Demo mode (demo-mode epic, PRP 02): the fixture-derived stat chips,
 * refresh/reset, day-at-a-glance, filters and task board only render while
 * `demo` is on — off is this app's new default. The stat row is gated
 * along with everything else specifically because `responses`/`schedule`
 * read straight off the FIXTURE_* constants (not `workingTasks`), so
 * without this they'd keep showing full fixture counts even with demo off.
 * `RealBoardTasks` always renders; with demo off it becomes the page's
 * only real content. The `demoOff` explainer block (title + body + demo
 * hint) only renders when there's genuinely nothing below it — with real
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

  const priorities = topPriorities(workingTasks).length
  const responses = needsResponse(FIXTURE_SLACK_MESSAGES, FIXTURE_GMAIL_MESSAGES).length
  const schedule = todaysSchedule(FIXTURE_CALENDAR_EVENTS).length
  const blocked = waitingOn(workingTasks).length
  const deadlines = upcomingDeadlines(workingTasks).length

  return (
    <div className="mc-scene h-full overflow-y-auto scrollbar-thin scrollbar-thumb-border/80 scrollbar-track-transparent">
      <div className="mc-wrap">
        <div className="mc-hero mc-in" style={{ '--mc-d': '0ms' } as CSSProperties}>
          <div className="mc-sweep" aria-hidden="true" />
          <div className="mc-hero-top">
            <div>
              <div className="mc-eyebrow" style={{ textTransform: 'uppercase' }}>
                <span className="mc-live-dot" aria-hidden="true" />
                {t('title')}
              </div>
              <h1 className="mc-greeting">{t('greeting', { name: firstName })}</h1>
              <p className="mc-subline">{t('subtitle')}</p>
              {demo && (
                <p className="mc-subline flex flex-wrap items-center gap-2">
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

          {demo && (
            <>
              <div className="mc-hero-stats">
                <span className="mc-stat-chip" style={{ '--mc-chip-rgb': 'var(--mc-error-rgb)' } as CSSProperties}><span className="mc-dot" /><b>{priorities}</b> {t('sections.priorities').toLowerCase()}</span>
                <span className="mc-stat-chip" style={{ '--mc-chip-rgb': 'var(--primary-rgb)' } as CSSProperties}><span className="mc-dot" /><b>{responses}</b> {t('sections.needsResponse').toLowerCase()}</span>
                <span className="mc-stat-chip" style={{ '--mc-chip-rgb': 'var(--mc-calendar-rgb)' } as CSSProperties}><span className="mc-dot" /><b>{schedule}</b> {t('sections.schedule').toLowerCase()}</span>
                <span className="mc-stat-chip" style={{ '--mc-chip-rgb': 'var(--mc-warning-rgb)' } as CSSProperties}><span className="mc-dot" /><b>{blocked}</b> {t('sections.waitingOn').toLowerCase()}</span>
                <span className="mc-stat-chip" style={{ '--mc-chip-rgb': 'var(--gold-rgb)' } as CSSProperties}><span className="mc-dot" /><b>{deadlines}</b> {t('sections.deadlines').toLowerCase()}</span>
              </div>

              <RefreshResetControls />
            </>
          )}
        </div>

        {demo ? (
          <>
            <DayAtAGlance tasks={workingTasks} source={source} />

            <div className="mc-section-head mc-in" style={{ '--mc-d': '300ms' } as CSSProperties}>
              <div className="mc-section-title"><h2>{t('board.title')}</h2></div>
              <button type="button" onClick={() => setNewTaskOpen(true)} className="mc-hud-btn" style={{ background: 'var(--primary)', color: '#fff', borderColor: 'transparent' }}>
                <Plus className="size-3.5" /> {t('new.button')}
              </button>
            </div>

            <SourceFilterChips />
            <TaskBoard tasks={filteredTasks} onSelectTask={setSelectedTaskId} />
          </>
        ) : hasRealTasks ? (
          <DemoModeHint className="mc-subline mc-in" />
        ) : (
          <div className="mc-demo-off mc-in" style={{ '--mc-d': '80ms' } as CSSProperties}>
            <div className="mc-section-title"><h2>{t('demoOff.title')}</h2></div>
            <p className="mc-subline">{t('demoOff.body')}</p>
            <DemoModeHint className="mc-subline" />
          </div>
        )}

        <RealBoardTasks />
      </div>

      <TaskDetailPanel task={selectedTask} onClose={() => setSelectedTaskId(null)} onStatusChange={updateStatus} />
      <NewTaskForm open={newTaskOpen} onClose={() => setNewTaskOpen(false)} onCreate={addTask} />
    </div>
  )
}
