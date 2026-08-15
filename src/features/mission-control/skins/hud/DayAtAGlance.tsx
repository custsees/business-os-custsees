'use client'

import type { CSSProperties, ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { AlertCircle, MessageCircle, CalendarClock, Hourglass, Flag } from 'lucide-react'
import {
  topPriorities,
  needsResponse,
  todaysSchedule,
  waitingOn,
  upcomingDeadlines,
} from '../../lib/selectors'
import { FIXTURE_SLACK_MESSAGES, FIXTURE_GMAIL_MESSAGES, FIXTURE_CALENDAR_EVENTS } from '../../data'
import type { FixtureSource, MissionTask } from '../../types'
import { HUD_SOURCE_HUE } from './colors'

function formatTime(iso: string | undefined): string | null {
  if (!iso) return null
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' })
}

interface TileProps {
  icon: ReactNode
  iconRgb: string
  title: string
  count: number
  anchor?: boolean
  delay: string
  children: ReactNode
}

function Tile({ icon, iconRgb, title, count, anchor, delay, children }: TileProps) {
  return (
    <section
      className={`mc-tile mc-in ${anchor ? 'mc-tile--anchor' : ''}`}
      style={{ '--mc-d': delay } as CSSProperties}
    >
      <div className="mc-tile-head">
        <div className="mc-tile-title-row">
          <span className="mc-icon-badge" style={{ '--mc-ic-rgb': iconRgb } as CSSProperties}>{icon}</span>
          <h3>{title}</h3>
        </div>
        <span className="mc-count-badge" style={{ '--mc-ic-rgb': iconRgb } as CSSProperties}>{count}</span>
      </div>
      {children}
    </section>
  )
}

function EmptyRow({ message }: { message: string }) {
  return <p className="mc-empty">{message}</p>
}

/**
 * HUD skin's Day-at-a-glance bento (mission-control-skins epic, PRP 04) —
 * five glass tiles, "Top priorities" as the anchor (larger, red glow ring).
 * Reads the exact same selectors as every other skin's DayAtAGlance.
 */
export function DayAtAGlance({ tasks, source }: { tasks: readonly MissionTask[]; source: FixtureSource | null }) {
  const t = useTranslations('missionControl')
  const tasksFiltered = source ? tasks.filter((task) => task.source === source) : tasks

  const priorities = topPriorities(tasksFiltered)
  const responses = needsResponse(
    !source || source === 'slack' ? FIXTURE_SLACK_MESSAGES : [],
    !source || source === 'gmail' ? FIXTURE_GMAIL_MESSAGES : [],
  )
  const schedule = !source || source === 'calendar' ? todaysSchedule(FIXTURE_CALENDAR_EVENTS) : []
  const blocked = waitingOn(tasksFiltered)
  const deadlines = upcomingDeadlines(tasksFiltered)

  return (
    <div className="mc-bento">
      <Tile icon={<AlertCircle />} iconRgb="var(--mc-error-rgb)" title={t('sections.priorities')} count={priorities.length} anchor delay="120ms">
        {priorities.length === 0 ? (
          <EmptyRow message={t('empty.priorities')} />
        ) : (
          priorities.map((task) => (
            <div key={task.id} className="mc-row">
              <p className="mc-row-t">{task.title}</p>
              <p className="mc-row-m">
                <span className="mc-src-dot" style={{ '--mc-sd-rgb': HUD_SOURCE_HUE[task.source] } as CSSProperties} aria-hidden="true" />
                {[task.person, formatTime(task.dueAt)].filter(Boolean).join(' · ')}
              </p>
            </div>
          ))
        )}
      </Tile>

      <Tile icon={<MessageCircle />} iconRgb="var(--primary-rgb)" title={t('sections.needsResponse')} count={responses.length} delay="170ms">
        {responses.length === 0 ? (
          <EmptyRow message={t('empty.needsResponse')} />
        ) : (
          responses.map((item) => (
            <a key={item.id} href={item.url} target="_blank" rel="noreferrer" className="mc-row">
              <p className="mc-row-t">{item.title}</p>
              <p className="mc-row-m">
                <span className="mc-src-dot" style={{ '--mc-sd-rgb': HUD_SOURCE_HUE[item.source] } as CSSProperties} aria-hidden="true" />
                {item.preview}
              </p>
            </a>
          ))
        )}
      </Tile>

      <Tile icon={<CalendarClock />} iconRgb="var(--mc-calendar-rgb)" title={t('sections.schedule')} count={schedule.length} delay="220ms">
        {schedule.length === 0 ? (
          <EmptyRow message={t('empty.schedule')} />
        ) : (
          schedule.map((event) => (
            <div key={event.id} className="mc-row">
              <p className="mc-row-t">{event.title}</p>
              <p className="mc-row-m">{formatTime(event.startsAt)}–{formatTime(event.endsAt)} · {event.location}</p>
            </div>
          ))
        )}
      </Tile>

      <Tile icon={<Hourglass />} iconRgb="var(--mc-warning-rgb)" title={t('sections.waitingOn')} count={blocked.length} delay="270ms">
        {blocked.length === 0 ? (
          <EmptyRow message={t('empty.waitingOn')} />
        ) : (
          blocked.map((task) => (
            <div key={task.id} className="mc-row">
              <p className="mc-row-t">{task.title}</p>
              <p className="mc-row-m">
                <span className="mc-src-dot" style={{ '--mc-sd-rgb': HUD_SOURCE_HUE[task.source] } as CSSProperties} aria-hidden="true" />
                {t('waitingOnPerson', { person: task.waitingOn ?? '' })}
              </p>
            </div>
          ))
        )}
      </Tile>

      <Tile icon={<Flag />} iconRgb="var(--gold-rgb)" title={t('sections.deadlines')} count={deadlines.length} delay="320ms">
        {deadlines.length === 0 ? (
          <EmptyRow message={t('empty.deadlines')} />
        ) : (
          deadlines.map((task) => (
            <div key={task.id} className="mc-row">
              <p className="mc-row-t">{task.title}</p>
              {formatTime(task.dueAt) && <p className="mc-row-m">{formatTime(task.dueAt)}</p>}
            </div>
          ))
        )}
      </Tile>
    </div>
  )
}
