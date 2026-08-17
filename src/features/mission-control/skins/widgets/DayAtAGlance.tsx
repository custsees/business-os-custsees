'use client'

import dynamic from 'next/dynamic'
import { forwardRef, type ComponentPropsWithoutRef, type CSSProperties, type ReactNode } from 'react'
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
import type { GlanceLayout, GlanceWidgetId } from '../../layout/store'
import { WIDGETS_SOURCE_HUE } from './colors'
import { MomentumRings } from './MomentumRings'

// react-grid-layout measures its container via ResizeObserver — client-only,
// and dynamically imported (mc-custom-layout epic, PRP 01 hazard 6) so it
// never runs server-side and never ships in a route other than this one's.
const GlanceGrid = dynamic(() => import('../../layout/GlanceGrid').then((mod) => mod.GlanceGrid), { ssr: false })
const GlanceWidgetControls = dynamic(() => import('../../layout/GlanceGrid').then((mod) => mod.GlanceWidgetControls), { ssr: false })

/** Reproduces this skin's pre-PRP-01 CSS-grid auto-placement exactly (4
 * cols desktop / 2 tablet / 1 mobile — see the now-removed `.mc-grid`/
 * `.mc-w-lg`/`.mc-w-md`/`.mc-w-sm` rules this replaces) so a first-ever
 * load with no persisted layout looks unchanged. */
const WIDGETS_DEFAULT_LAYOUT: GlanceLayout = {
  lg: [
    { i: 'momentum', x: 0, y: 0, w: 2, h: 2 },
    { i: 'priorities', x: 2, y: 0, w: 2, h: 1 },
    { i: 'needsResponse', x: 2, y: 1, w: 1, h: 1 },
    { i: 'schedule', x: 3, y: 1, w: 1, h: 1 },
    { i: 'waitingOn', x: 0, y: 2, w: 1, h: 1 },
    { i: 'deadlines', x: 1, y: 2, w: 1, h: 1 },
  ],
  sm: [
    { i: 'momentum', x: 0, y: 0, w: 2, h: 1 },
    { i: 'priorities', x: 0, y: 1, w: 2, h: 1 },
    { i: 'needsResponse', x: 0, y: 2, w: 1, h: 1 },
    { i: 'schedule', x: 1, y: 2, w: 1, h: 1 },
    { i: 'waitingOn', x: 0, y: 3, w: 1, h: 1 },
    { i: 'deadlines', x: 1, y: 3, w: 1, h: 1 },
  ],
  xs: [
    { i: 'momentum', x: 0, y: 0, w: 1, h: 2 },
    { i: 'priorities', x: 0, y: 2, w: 1, h: 1 },
    { i: 'needsResponse', x: 0, y: 3, w: 1, h: 1 },
    { i: 'schedule', x: 0, y: 4, w: 1, h: 1 },
    { i: 'waitingOn', x: 0, y: 5, w: 1, h: 1 },
    { i: 'deadlines', x: 0, y: 6, w: 1, h: 1 },
  ],
}

function DragGrip() {
  return (
    <span className="mc-gw-drag" aria-hidden="true">
      <svg viewBox="0 0 10 16" width="10" height="16" fill="currentColor">
        <circle cx="2" cy="2" r="1.3" />
        <circle cx="8" cy="2" r="1.3" />
        <circle cx="2" cy="8" r="1.3" />
        <circle cx="8" cy="8" r="1.3" />
        <circle cx="2" cy="14" r="1.3" />
        <circle cx="8" cy="14" r="1.3" />
      </svg>
    </span>
  )
}

function formatTime(iso: string | undefined): string | null {
  if (!iso) return null
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' })
}

interface WidgetProps extends ComponentPropsWithoutRef<'section'> {
  id: GlanceWidgetId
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

/** `forwardRef` + merged `className`/`style`/`...rest` is load-bearing, not
 * cosmetic (mc-custom-layout epic — found live, PRP 05): react-grid-layout's
 * `<GridItem>` positions a widget by `cloneElement`-ing it with `ref`,
 * `className`, and `style` (the actual `left/top/width/height`). Those only
 * land on a real DOM node — a function component that doesn't forward them
 * silently drops react-grid-layout's positioning AND the ref its drag/resize
 * handlers need, which is exactly why every widget except the one raw
 * `<section>` (momentum, in this same file) rendered unstyled and immovable. */
const Widget = forwardRef<HTMLElement, WidgetProps>(function Widget(
  { id, glow, icon, plainIcon, title, count, delay, children, className, style, ...rest },
  ref,
) {
  const iconTileStyle: CSSProperties = plainIcon
    ? { background: '#fff', border: '1px solid var(--mc-hairline)', boxShadow: 'none' }
    : ({ background: `linear-gradient(160deg, rgb(${glow}), rgba(${glow}, 0.72))`, '--mc-halo-rgb': glow } as CSSProperties)

  return (
    <section
      ref={ref}
      className={['mc-w', 'mc-in', className].filter(Boolean).join(' ')}
      style={{ '--mc-w-rgb': glow, '--mc-d': delay, ...style } as CSSProperties}
      {...rest}
    >
      <div className="mc-w-head">
        <span className="mc-icon-tile" style={iconTileStyle}>
          {icon}
        </span>
        {title && <span className="mc-w-title">{title}</span>}
        {count !== undefined && <span className="mc-w-count mc-num">{count}</span>}
        <DragGrip />
      </div>
      <GlanceWidgetControls id={id} />
      {children}
    </section>
  )
})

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
    <GlanceGrid
      skin="widgets"
      defaultLayout={WIDGETS_DEFAULT_LAYOUT}
      widgets={[
        {
          id: 'momentum',
          node: (
            <section className="mc-w mc-in" style={{ '--mc-w-rgb': 'var(--mc-blue)', '--mc-d': '100ms' } as CSSProperties}>
              <div className="mc-w-head"><span className="mc-w-title">{t('momentum.title')}</span><DragGrip /></div>
              <GlanceWidgetControls id="momentum" />
              <MomentumRings tasks={tasks} />
            </section>
          ),
        },
        {
          id: 'priorities',
          node: (
            <Widget
              id="priorities"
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
          ),
        },
        {
          id: 'needsResponse',
          node: (
            <Widget
              id="needsResponse"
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
          ),
        },
        {
          id: 'schedule',
          node: (
            <Widget
              id="schedule"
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
          ),
        },
        {
          id: 'waitingOn',
          node: (
            <Widget
              id="waitingOn"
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
          ),
        },
        {
          id: 'deadlines',
          node: (
            <Widget
              id="deadlines"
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
          ),
        },
      ]}
    />
  )
}
