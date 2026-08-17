'use client'

import dynamic from 'next/dynamic'
import { forwardRef, type ComponentPropsWithoutRef, type CSSProperties, type ReactNode } from 'react'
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
import type { GlanceLayout, GlanceWidgetId } from '../../layout/store'
import { HUD_SOURCE_HUE } from './colors'

// react-grid-layout measures its container via ResizeObserver — client-only,
// dynamically imported (mc-custom-layout epic, PRP 01 hazard 6) so it never
// runs server-side and never ships in a route other than this one's.
const GlanceGrid = dynamic(() => import('../../layout/GlanceGrid').then((mod) => mod.GlanceGrid), { ssr: false })
const GlanceWidgetControls = dynamic(() => import('../../layout/GlanceGrid').then((mod) => mod.GlanceWidgetControls), { ssr: false })

/** Reproduces the pre-PRP-03 bento's auto-placement exactly (4 cols
 * desktop / 2 tablet / 1 mobile — see the now-removed `.mc-tile--anchor`
 * grid-column/grid-row span rules this replaces) at all three breakpoints,
 * so a first-ever load with no persisted layout looks unchanged. HUD's own
 * breakpoints (980px/480px) already match `<GlanceGrid>`'s defaults, so
 * this skin passes neither `breakpoints` nor `cols`. */
const HUD_DEFAULT_LAYOUT: GlanceLayout = {
  lg: [
    { i: 'priorities', x: 0, y: 0, w: 2, h: 2 },
    { i: 'needsResponse', x: 2, y: 0, w: 1, h: 1 },
    { i: 'schedule', x: 3, y: 0, w: 1, h: 1 },
    { i: 'waitingOn', x: 2, y: 1, w: 1, h: 1 },
    { i: 'deadlines', x: 3, y: 1, w: 1, h: 1 },
  ],
  sm: [
    { i: 'priorities', x: 0, y: 0, w: 2, h: 1 },
    { i: 'needsResponse', x: 0, y: 1, w: 1, h: 1 },
    { i: 'schedule', x: 1, y: 1, w: 1, h: 1 },
    { i: 'waitingOn', x: 0, y: 2, w: 1, h: 1 },
    { i: 'deadlines', x: 1, y: 2, w: 1, h: 1 },
  ],
  xs: [
    { i: 'priorities', x: 0, y: 0, w: 1, h: 1 },
    { i: 'needsResponse', x: 0, y: 1, w: 1, h: 1 },
    { i: 'schedule', x: 0, y: 2, w: 1, h: 1 },
    { i: 'waitingOn', x: 0, y: 3, w: 1, h: 1 },
    { i: 'deadlines', x: 0, y: 4, w: 1, h: 1 },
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

interface TileProps extends ComponentPropsWithoutRef<'section'> {
  id: GlanceWidgetId
  icon: ReactNode
  iconRgb: string
  title: string
  count: number
  /** Purely the visual glow ring now (mc-custom-layout epic, PRP 03) —
   * `.mc-tile--anchor` used to ALSO carry the grid-column/grid-row span
   * that made priorities the large tile; `<GlanceGrid>` owns sizing now,
   * so this prop keeps only the part of the old rule that isn't a layout
   * concern. */
  anchor?: boolean
  delay: string
  children: ReactNode
}

/** `forwardRef` + merged `className`/`style`/`...rest` is load-bearing, not
 * cosmetic (mc-custom-layout epic — found live, PRP 05): react-grid-layout's
 * `<GridItem>` positions a tile by `cloneElement`-ing it with `ref`,
 * `className`, and `style` (the actual `left/top/width/height`). Those only
 * land on a real DOM node — a plain function component that doesn't forward
 * them silently drops react-grid-layout's positioning entirely, which is
 * exactly what made every HUD tile render unstyled and immovable. */
const Tile = forwardRef<HTMLElement, TileProps>(function Tile(
  { id, icon, iconRgb, title, count, anchor, delay, children, className, style, ...rest },
  ref,
) {
  return (
    <section
      ref={ref}
      className={['mc-tile', 'mc-in', anchor ? 'mc-tile--anchor' : null, className].filter(Boolean).join(' ')}
      style={{ '--mc-d': delay, ...style } as CSSProperties}
      {...rest}
    >
      <div className="mc-tile-head">
        <div className="mc-tile-title-row">
          <span className="mc-icon-badge" style={{ '--mc-ic-rgb': iconRgb } as CSSProperties}>{icon}</span>
          <h3>{title}</h3>
        </div>
        <div className="mc-tile-trailing">
          <span className="mc-count-badge" style={{ '--mc-ic-rgb': iconRgb } as CSSProperties}>{count}</span>
          <DragGrip />
        </div>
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
 * HUD skin's Day-at-a-glance bento (mission-control-skins epic, PRP 04;
 * converted to a free drag-resize grid by mc-custom-layout epic, PRP 03) —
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
    <GlanceGrid
      skin="hud"
      defaultLayout={HUD_DEFAULT_LAYOUT}
      widgets={[
        {
          id: 'priorities',
          node: (
            <Tile id="priorities" icon={<AlertCircle />} iconRgb="var(--mc-error-rgb)" title={t('sections.priorities')} count={priorities.length} anchor delay="120ms">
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
          ),
        },
        {
          id: 'needsResponse',
          node: (
            <Tile id="needsResponse" icon={<MessageCircle />} iconRgb="var(--primary-rgb)" title={t('sections.needsResponse')} count={responses.length} delay="170ms">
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
          ),
        },
        {
          id: 'schedule',
          node: (
            <Tile id="schedule" icon={<CalendarClock />} iconRgb="var(--mc-calendar-rgb)" title={t('sections.schedule')} count={schedule.length} delay="220ms">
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
          ),
        },
        {
          id: 'waitingOn',
          node: (
            <Tile id="waitingOn" icon={<Hourglass />} iconRgb="var(--mc-warning-rgb)" title={t('sections.waitingOn')} count={blocked.length} delay="270ms">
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
          ),
        },
        {
          id: 'deadlines',
          node: (
            <Tile id="deadlines" icon={<Flag />} iconRgb="var(--gold-rgb)" title={t('sections.deadlines')} count={deadlines.length} delay="320ms">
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
          ),
        },
      ]}
    />
  )
}
