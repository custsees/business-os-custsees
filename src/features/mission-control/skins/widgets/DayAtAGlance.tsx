'use client'

import type { CSSProperties, ReactNode } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import {
  topPriorities,
  needsResponse,
  todaysSchedule,
  waitingOn,
  upcomingDeadlines,
} from '../../lib/selectors'
import { FIXTURE_SLACK_MESSAGES, FIXTURE_GMAIL_MESSAGES, FIXTURE_CALENDAR_EVENTS } from '../../data'
import type { FixtureSource, MissionTask } from '../../types'
import { WIDGETS_SOURCE_HUE } from './colors'
import { MomentumRings } from './MomentumRings'

function formatTime(iso: string | undefined): string | null {
  if (!iso) return null
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' })
}

interface WidgetProps {
  size: 'lg' | 'md' | 'sm'
  glow: string
  icon: ReactNode
  /** The calendar widget's live day-number icon is white/bordered, like the
   * real Calendar app icon — not a colored gradient tile like every other
   * widget's icon. */
  plainIcon?: boolean
  title?: string
  count?: number
  delay: string
  children: ReactNode
}

function Widget({ size, glow, icon, plainIcon, title, count, delay, children }: WidgetProps) {
  const iconTileStyle: CSSProperties = plainIcon
    ? { background: '#fff', border: '1px solid var(--mc-hairline)', boxShadow: 'none' }
    : ({ background: `linear-gradient(160deg, rgb(${glow}), rgba(${glow}, 0.72))`, '--mc-halo-rgb': glow } as CSSProperties)

  return (
    <section
      className={`mc-w mc-w-${size} mc-in`}
      style={{ '--mc-w-rgb': glow, '--mc-d': delay } as CSSProperties}
    >
      <div className="mc-w-head">
        <span className="mc-icon-tile" style={iconTileStyle}>
          {icon}
        </span>
        {title && <span className="mc-w-title">{title}</span>}
        {count !== undefined && <span className="mc-w-count mc-num">{count}</span>}
      </div>
      {children}
    </section>
  )
}

function EmptyRow({ message }: { message: string }) {
  return <p className="mc-empty">{message}</p>
}

/**
 * Widgets skin's Day-at-a-glance grid (mission-control-skins epic, PRP 03)
 * — the "Today's momentum" rings anchor the layout (large family, 2x2),
 * with the five glance regions as small/medium widgets around it. Reads
 * the exact same selectors as every other skin's DayAtAGlance.
 */
export function DayAtAGlance({ tasks, source }: { tasks: readonly MissionTask[]; source: FixtureSource | null }) {
  const t = useTranslations('missionControl')
  const locale = useLocale()
  const tasksFiltered = source ? tasks.filter((task) => task.source === source) : tasks

  const priorities = topPriorities(tasksFiltered)
  const responses = needsResponse(
    !source || source === 'slack' ? FIXTURE_SLACK_MESSAGES : [],
    !source || source === 'gmail' ? FIXTURE_GMAIL_MESSAGES : [],
  )
  const schedule = !source || source === 'calendar' ? todaysSchedule(FIXTURE_CALENDAR_EVENTS) : []
  const blocked = waitingOn(tasksFiltered)
  const deadlines = upcomingDeadlines(tasksFiltered)
  const today = new Date().toLocaleDateString(locale, { day: 'numeric' })

  return (
    <div className="mc-grid">
      <section className="mc-w mc-w-lg mc-in" style={{ '--mc-w-rgb': 'var(--mc-blue)', '--mc-d': '100ms' } as CSSProperties}>
        <div className="mc-w-head"><span className="mc-w-title">{t('momentum.title')}</span></div>
        <MomentumRings tasks={tasks} />
      </section>

      <Widget
        size="md"
        glow="var(--mc-red)"
        icon={<svg viewBox="0 0 24 24" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6h11M9 12h11M9 18h11" /><path d="M4 6l1 1 2-2" /><path d="M4 12l1 1 2-2" /><path d="M4 18l1 1 2-2" /></svg>}
        title={t('sections.priorities')}
        count={priorities.length}
        delay="140ms"
      >
        {priorities.length === 0 ? (
          <EmptyRow message={t('empty.priorities')} />
        ) : (
          priorities.map((task) => (
            <div key={task.id} className="mc-list-row">
              <span className="mc-row-dot" style={{ background: WIDGETS_SOURCE_HUE[task.source] }} aria-hidden="true" />
              <div className="mc-row-text">
                <p className="mc-row-title">{task.title}</p>
                <p className="mc-row-meta">{[task.person, formatTime(task.dueAt)].filter(Boolean).join(' · ')}</p>
              </div>
            </div>
          ))
        )}
      </Widget>

      <Widget
        size="sm"
        glow="var(--mc-green)"
        icon={<svg viewBox="0 0 24 24" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5z" /></svg>}
        count={responses.length}
        delay="180ms"
      >
        <div className="mc-w-subtitle">{t('sections.needsResponse')}</div>
        {responses.length === 0 ? (
          <EmptyRow message={t('empty.needsResponse')} />
        ) : (
          responses.map((item) => (
            <a key={item.id} href={item.url} target="_blank" rel="noreferrer" className="mc-list-row" style={{ textDecoration: 'none', color: 'inherit' }}>
              <div className="mc-row-text">
                <p className="mc-row-title">{item.title}</p>
                <p className="mc-row-meta">{item.preview}</p>
              </div>
            </a>
          ))
        )}
      </Widget>

      <Widget
        size="sm"
        glow="var(--mc-red)"
        plainIcon
        icon={<span className="mc-num-day" aria-hidden="true">{today}</span>}
        count={schedule.length}
        delay="210ms"
      >
        <div className="mc-w-subtitle">{t('sections.schedule')}</div>
        {schedule.length === 0 ? (
          <EmptyRow message={t('empty.schedule')} />
        ) : (
          schedule.map((event) => (
            <div key={event.id} className="mc-list-row">
              <div className="mc-row-text">
                <p className="mc-row-title">{event.title}</p>
                <p className="mc-row-meta">{formatTime(event.startsAt)}–{formatTime(event.endsAt)} · {event.location}</p>
              </div>
            </div>
          ))
        )}
      </Widget>

      <Widget
        size="sm"
        glow="var(--mc-purple)"
        icon={<svg viewBox="0 0 24 24" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M6 2h12M6 22h12M6 2c0 5 12 5 12 10s-12 5-12 10M18 2c0 5-12 5-12 10s12 5 12 10" /></svg>}
        count={blocked.length}
        delay="240ms"
      >
        <div className="mc-w-subtitle">{t('sections.waitingOn')}</div>
        {blocked.length === 0 ? (
          <EmptyRow message={t('empty.waitingOn')} />
        ) : (
          blocked.map((task) => (
            <div key={task.id} className="mc-list-row">
              <div className="mc-row-text">
                <p className="mc-row-title">{task.title}</p>
                <p className="mc-row-meta">{t('waitingOnPerson', { person: task.waitingOn ?? '' })}</p>
              </div>
            </div>
          ))
        )}
      </Widget>

      <Widget
        size="sm"
        glow="var(--mc-orange)"
        icon={<svg viewBox="0 0 24 24" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 22V4a1 1 0 0 1 1-1h13.5a.5.5 0 0 1 .4.8L15 9l3.9 5.2a.5.5 0 0 1-.4.8H5" /></svg>}
        count={deadlines.length}
        delay="270ms"
      >
        <div className="mc-w-subtitle">{t('sections.deadlines')}</div>
        {deadlines.length === 0 ? (
          <EmptyRow message={t('empty.deadlines')} />
        ) : (
          deadlines.map((task) => (
            <div key={task.id} className="mc-list-row">
              <div className="mc-row-text">
                <p className="mc-row-title">{task.title}</p>
                {formatTime(task.dueAt) && <p className="mc-row-meta">{formatTime(task.dueAt)}</p>}
              </div>
            </div>
          ))
        )}
      </Widget>
    </div>
  )
}
