'use client'

import dynamic from 'next/dynamic'
import { forwardRef, type ComponentPropsWithoutRef, type CSSProperties, type ReactNode } from 'react'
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
import type { GlanceLayout, GlanceWidgetId } from '../../layout/store'
import { PAPER_SOURCE_EDGE } from './colors'

// react-grid-layout measures its container via ResizeObserver — client-only,
// dynamically imported (mc-custom-layout epic, PRP 01 hazard 6) so it never
// runs server-side and never ships in a route other than this one's.
const GlanceGrid = dynamic(() => import('../../layout/GlanceGrid').then((mod) => mod.GlanceGrid), { ssr: false })
const GlanceWidgetControls = dynamic(() => import('../../layout/GlanceGrid').then((mod) => mod.GlanceWidgetControls), { ssr: false })

/** Paper's own breakpoints (`skin.css`'s `@media` cutoffs, 1000px/560px —
 * distinct from Widgets' 980px/480px) so this tile grid reflows in step
 * with the rest of the page. */
const PAPER_BREAKPOINTS = { lg: 1000, sm: 560, xs: 0 }
const PAPER_COLS = { lg: 6, sm: 2, xs: 1 }

/** Reproduces the pre-PRP-02 `grid-template-areas` bento exactly (see the
 * now-removed `.mc-bento`/`.mc-tile-*` rules this replaces) at all three
 * breakpoints, so a first-ever load with no persisted layout looks
 * unchanged. */
const PAPER_DEFAULT_LAYOUT: GlanceLayout = {
  lg: [
    { i: 'priorities', x: 0, y: 0, w: 4, h: 2 },
    { i: 'needsResponse', x: 4, y: 0, w: 2, h: 1 },
    { i: 'schedule', x: 4, y: 1, w: 2, h: 2 },
    { i: 'waitingOn', x: 0, y: 2, w: 2, h: 1 },
    { i: 'deadlines', x: 2, y: 2, w: 2, h: 1 },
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
  edge: string
  icon: ReactNode
  title: string
  count: number
  delay: string
  /** Purely typographic (bigger chip-row title) — decoupled from grid
   * placement now that `<GlanceGrid>` owns sizing (mc-custom-layout epic,
   * PRP 02). Only the priorities tile sets this, same as before. */
  emphasis?: boolean
  children: ReactNode
}

/** `forwardRef` + merged `className`/`style`/`...rest` is load-bearing, not
 * cosmetic (mc-custom-layout epic — found live, PRP 05): react-grid-layout's
 * `<GridItem>` positions a tile by `cloneElement`-ing it with `ref`,
 * `className`, and `style` (the actual `left/top/width/height`). Those only
 * land on a real DOM node — a plain function component that doesn't forward
 * them silently drops react-grid-layout's positioning entirely, which is
 * exactly what made every Paper tile render unstyled and immovable. */
const Tile = forwardRef<HTMLElement, TileProps>(function Tile(
  { id, edge, icon, title, count, delay, emphasis, children, className, style, ...rest },
  ref,
) {
  return (
    <section
      ref={ref}
      className={['mc-slab', 'mc-tile', 'mc-settle', emphasis ? 'mc-tile--emphasis' : null, className].filter(Boolean).join(' ')}
      style={{ '--mc-edge': edge, '--mc-d': delay, ...style } as CSSProperties}
      {...rest}
    >
      <div className="mc-tile-head">
        <span className="mc-pillow">{icon}</span>
        <h3 className="mc-tile-title">{title}</h3>
        <span className="mc-tally mc-num">{count}</span>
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
 * The Day-at-a-glance bento, Paper skin (mission-control-skins epic, PRP 02;
 * converted to a free drag-resize grid by mc-custom-layout epic, PRP 02)
 * — each tile an acrylic slab tinted in its own edge colour. Reads the
 * exact same selectors and fixture data as the hud skin's `DayAtAGlance`
 * — only the presentation differs.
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
      skin="paper"
      defaultLayout={PAPER_DEFAULT_LAYOUT}
      cols={PAPER_COLS}
      breakpoints={PAPER_BREAKPOINTS}
      widgets={[
        {
          id: 'priorities',
          node: (
            <Tile
              id="priorities"
              edge="var(--mc-magenta)"
              icon={<svg viewBox="0 0 24 24" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6h11M9 12h11M9 18h11" /><path d="M4 6l1 1 2-2" /><path d="M4 12l1 1 2-2" /><path d="M4 18l1 1 2-2" /></svg>}
              title={t('sections.priorities')}
              count={priorities.length}
              delay="120ms"
              emphasis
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
          ),
        },
        {
          id: 'needsResponse',
          node: (
            <Tile
              id="needsResponse"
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
          ),
        },
        {
          id: 'schedule',
          node: (
            <Tile
              id="schedule"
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
          ),
        },
        {
          id: 'waitingOn',
          node: (
            <Tile
              id="waitingOn"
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
          ),
        },
        {
          id: 'deadlines',
          node: (
            <Tile
              id="deadlines"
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
          ),
        },
      ]}
    />
  )
}
