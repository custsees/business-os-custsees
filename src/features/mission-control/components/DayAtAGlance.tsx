'use client'

import { useTranslations } from 'next-intl'
import { AlertCircle, MessageCircle, CalendarClock, Hourglass, Flag } from 'lucide-react'
import type { ReactNode } from 'react'
import { useMissionControlStore } from '../stores/mission-control-store'
import {
  topPriorities,
  needsResponse,
  todaysSchedule,
  waitingOn,
  upcomingDeadlines,
} from '../lib/selectors'
import { FIXTURE_SLACK_MESSAGES, FIXTURE_GMAIL_MESSAGES, FIXTURE_CALENDAR_EVENTS } from '../data'

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' })
}

interface TileProps {
  id: string
  icon: ReactNode
  title: string
  span?: string
  children: ReactNode
}

function Tile({ id, icon, title, span, children }: TileProps) {
  return (
    <section
      id={id}
      className={`solid-card flex flex-col gap-2.5 p-4 ${span ?? ''}`}
    >
      <div className="flex items-center gap-2">
        {icon}
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      </div>
      <div className="flex flex-col gap-2 text-xs">{children}</div>
    </section>
  )
}

function EmptyRow({ message }: { message: string }) {
  return <p className="text-muted">{message}</p>
}

/** The Day-at-a-glance bento (mission-control epic, PRP 02) — five regions,
 * unequal tile sizes so the layout reads as a bento rather than a uniform
 * card grid. "Top priorities" is the visual anchor (largest, strongest
 * accent); everything else stays quiet. Collapses to one column at 390px
 * via the grid's own responsive classes, no separate mobile layout. */
export function DayAtAGlance() {
  const t = useTranslations('missionControl')
  const tasks = useMissionControlStore((s) => s.tasks)

  const priorities = topPriorities(tasks)
  const responses = needsResponse(FIXTURE_SLACK_MESSAGES, FIXTURE_GMAIL_MESSAGES)
  const schedule = todaysSchedule(FIXTURE_CALENDAR_EVENTS)
  const blocked = waitingOn(tasks)
  const deadlines = upcomingDeadlines(tasks)

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Tile
        id="priorities"
        icon={<AlertCircle className="size-4 text-error" />}
        title={t('sections.priorities')}
        span="lg:col-span-2 lg:row-span-2"
      >
        {priorities.length === 0 ? (
          <EmptyRow message={t('empty.priorities')} />
        ) : (
          priorities.map((task) => (
            <div key={task.id} className="rounded-lg border border-border-subtle bg-card/60 p-2.5">
              <p className="font-medium text-foreground">{task.title}</p>
              <p className="mt-0.5 text-muted">{task.person} · {formatTime(task.dueAt)}</p>
            </div>
          ))
        )}
      </Tile>

      <Tile id="needs-response" icon={<MessageCircle className="size-4 text-primary" />} title={t('sections.needsResponse')}>
        {responses.length === 0 ? (
          <EmptyRow message={t('empty.needsResponse')} />
        ) : (
          responses.map((item) => (
            <a key={item.id} href={item.url} target="_blank" rel="noreferrer" className="rounded-lg border border-border-subtle bg-card/60 p-2 hover:border-border-accent">
              <p className="font-medium text-foreground">{item.title}</p>
              <p className="mt-0.5 truncate text-muted">{item.preview}</p>
            </a>
          ))
        )}
      </Tile>

      <Tile id="schedule" icon={<CalendarClock className="size-4 text-primary" />} title={t('sections.schedule')}>
        {schedule.length === 0 ? (
          <EmptyRow message={t('empty.schedule')} />
        ) : (
          schedule.map((event) => (
            <div key={event.id} className="rounded-lg border border-border-subtle bg-card/60 p-2">
              <p className="font-medium text-foreground">{event.title}</p>
              <p className="mt-0.5 text-muted">{formatTime(event.startsAt)}–{formatTime(event.endsAt)} · {event.location}</p>
            </div>
          ))
        )}
      </Tile>

      <Tile id="waiting-on" icon={<Hourglass className="size-4 text-warning" />} title={t('sections.waitingOn')}>
        {blocked.length === 0 ? (
          <EmptyRow message={t('empty.waitingOn')} />
        ) : (
          blocked.map((task) => (
            <div key={task.id} className="rounded-lg border border-border-subtle bg-card/60 p-2">
              <p className="font-medium text-foreground">{task.title}</p>
              <p className="mt-0.5 text-muted">{t('waitingOnPerson', { person: task.waitingOn ?? '' })}</p>
            </div>
          ))
        )}
      </Tile>

      <Tile id="deadlines" icon={<Flag className="size-4 text-primary" />} title={t('sections.deadlines')}>
        {deadlines.length === 0 ? (
          <EmptyRow message={t('empty.deadlines')} />
        ) : (
          deadlines.map((task) => (
            <div key={task.id} className="rounded-lg border border-border-subtle bg-card/60 p-2">
              <p className="font-medium text-foreground">{task.title}</p>
              <p className="mt-0.5 text-muted">{formatTime(task.dueAt)}</p>
            </div>
          ))
        )}
      </Tile>
    </div>
  )
}
