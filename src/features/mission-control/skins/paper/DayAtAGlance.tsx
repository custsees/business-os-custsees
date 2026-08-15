'use client'

import type { CSSProperties, ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import {
  topPriorities,
  needsResponse,
  todaysSchedule,
  waitingOn,
  upcomingDeadlines,
} from '../../lib/selectors'
import { FIXTURE_SLACK_MESSAGES, FIXTURE_GMAIL_MESSAGES, FIXTURE_CALENDAR_EVENTS } from '../../data'
import type { FixtureSource, MissionTask } from '../../types'
import { PAPER_SOURCE_EDGE } from './colors'

function formatTime(iso: string | undefined): string | null {
  if (!iso) return null
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' })
}

interface TileProps {
  areaClass: string
  edge: string
  icon: ReactNode
  title: string
  count: number
  delay: string
  children: ReactNode
}

function Tile({ areaClass, edge, icon, title, count, delay, children }: TileProps) {
  return (
    <section
      className={`mc-slab mc-tile mc-settle ${areaClass}`}
      style={{ '--mc-edge': edge, '--mc-d': delay } as CSSProperties}
    >
      <div className="mc-tile-head">
        <span className="mc-pillow">{icon}</span>
        <h3 className="mc-tile-title">{title}</h3>
        <span className="mc-tally mc-num">{count}</span>
      </div>
      {children}
    </section>
  )
}

function EmptyRow({ message }: { message: string }) {
  return <p className="mc-empty">{message}</p>
}

/**
 * The Day-at-a-glance bento, Paper skin (mission-control-skins epic, PRP 02)
 * — an irregular `grid-template-areas` layout (priorities 4×2, schedule
 * 2×2, the rest 2×1), each tile an acrylic slab tinted in its own edge
 * colour. Reads the exact same selectors and fixture data as the hud
 * skin's `DayAtAGlance` — only the presentation differs.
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
      <Tile
        areaClass="mc-tile-priorities"
        edge="var(--mc-magenta)"
        icon={<svg viewBox="0 0 24 24" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6h11M9 12h11M9 18h11" /><path d="M4 6l1 1 2-2" /><path d="M4 12l1 1 2-2" /><path d="M4 18l1 1 2-2" /></svg>}
        title={t('sections.priorities')}
        count={priorities.length}
        delay="120ms"
      >
        {priorities.length === 0 ? (
          <EmptyRow message={t('empty.priorities')} />
        ) : (
          priorities.map((task) => (
            <div key={task.id} className="mc-chip-row" style={{ '--mc-src': PAPER_SOURCE_EDGE[task.source] } as CSSProperties}>
              <p className="mc-chip-row-title">{task.title}</p>
              <p className="mc-chip-row-meta">{[task.person, formatTime(task.dueAt)].filter(Boolean).join(' · ')}</p>
            </div>
          ))
        )}
      </Tile>

      <Tile
        areaClass="mc-tile-reply"
        edge="var(--mc-violet)"
        icon={<svg viewBox="0 0 24 24" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5z" /></svg>}
        title={t('sections.needsResponse')}
        count={responses.length}
        delay="170ms"
      >
        {responses.length === 0 ? (
          <EmptyRow message={t('empty.needsResponse')} />
        ) : (
          responses.map((item) => (
            <a
              key={item.id}
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="mc-chip-row"
              style={{ '--mc-src': PAPER_SOURCE_EDGE[item.source] } as CSSProperties}
            >
              <p className="mc-chip-row-title">{item.title}</p>
              <p className="mc-chip-row-meta">{item.preview}</p>
            </a>
          ))
        )}
      </Tile>

      <Tile
        areaClass="mc-tile-schedule"
        edge="var(--mc-cobalt)"
        icon={<svg viewBox="0 0 24 24" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="3" /><path d="M3 10h18M8 2v4M16 2v4" /></svg>}
        title={t('sections.schedule')}
        count={schedule.length}
        delay="220ms"
      >
        {schedule.length === 0 ? (
          <EmptyRow message={t('empty.schedule')} />
        ) : (
          schedule.map((event) => (
            <div key={event.id} className="mc-chip-row" style={{ '--mc-src': 'var(--mc-cobalt)' } as CSSProperties}>
              <p className="mc-chip-row-title">{event.title}</p>
              <p className="mc-chip-row-meta">{formatTime(event.startsAt)}–{formatTime(event.endsAt)} · {event.location}</p>
            </div>
          ))
        )}
      </Tile>

      <Tile
        areaClass="mc-tile-waiting"
        edge="var(--mc-butter)"
        icon={<svg viewBox="0 0 24 24" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M6 2h12M6 22h12M6 2c0 5 12 5 12 10s-12 5-12 10M18 2c0 5-12 5-12 10s12 5 12 10" /></svg>}
        title={t('sections.waitingOn')}
        count={blocked.length}
        delay="270ms"
      >
        {blocked.length === 0 ? (
          <EmptyRow message={t('empty.waitingOn')} />
        ) : (
          blocked.map((task) => (
            <div key={task.id} className="mc-chip-row" style={{ '--mc-src': PAPER_SOURCE_EDGE[task.source] } as CSSProperties}>
              <p className="mc-chip-row-title">{task.title}</p>
              <p className="mc-chip-row-meta">{t('waitingOnPerson', { person: task.waitingOn ?? '' })}</p>
            </div>
          ))
        )}
      </Tile>

      <Tile
        areaClass="mc-tile-deadlines"
        edge="var(--mc-chartreuse)"
        icon={<svg viewBox="0 0 24 24" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 22V4a1 1 0 0 1 1-1h13.5a.5.5 0 0 1 .4.8L15 9l3.9 5.2a.5.5 0 0 1-.4.8H5" /></svg>}
        title={t('sections.deadlines')}
        count={deadlines.length}
        delay="320ms"
      >
        {deadlines.length === 0 ? (
          <EmptyRow message={t('empty.deadlines')} />
        ) : (
          deadlines.map((task) => (
            <div key={task.id} className="mc-chip-row" style={{ '--mc-src': PAPER_SOURCE_EDGE[task.source] } as CSSProperties}>
              <p className="mc-chip-row-title">{task.title}</p>
              {formatTime(task.dueAt) && <p className="mc-chip-row-meta">{formatTime(task.dueAt)}</p>}
            </div>
          ))
        )}
      </Tile>
    </div>
  )
}
