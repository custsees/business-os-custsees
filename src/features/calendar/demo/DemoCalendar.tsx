'use client'

import { useEffect, useMemo, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { addDays, format, startOfWeek } from 'date-fns'
import { Plus } from 'lucide-react'
import { DemoBadge } from '@/shared/components/DemoBadge'
import { DemoModeHint } from '@/shared/components/DemoModeHint'
import { useDemoCalendarStore } from './store'
import { demoCalendars, type DemoCalendarSource, type DemoEvent } from './data'
import { DemoEventDetailModal, DemoNewEventModal } from './DemoEventModal'
import type { Locale } from '@/i18n/config'

const GRID_START_HOUR = 7
const GRID_END_HOUR = 21
const GRID_HOURS = GRID_END_HOUR - GRID_START_HOUR

function calendarFor(calendars: DemoCalendarSource[], id: string): DemoCalendarSource | undefined {
  return calendars.find((c) => c.id === id)
}

function hourOf(iso: string): number {
  const d = new Date(iso)
  return d.getHours() + d.getMinutes() / 60
}

function dayIndex(monday: Date, iso: string): number {
  const d = new Date(iso)
  const diffMs = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
    - new Date(monday.getFullYear(), monday.getMonth(), monday.getDate()).getTime()
  return Math.round(diffMs / 86_400_000)
}

/**
 * The demo calendar (demo-mode epic, PRP 05) — a self-contained week grid
 * that never imports `useCalendarCommandCenter`, `useCronCalendarLayer`,
 * `useGoogleCalendarConnections`, a Supabase client, `local-first`'s event
 * functions, or an `/api/calendar/*` route. Same structural safety
 * guarantee `features/tasks/demo/DemoBoard.tsx` established: this tree has
 * no capability to reach Google or the real mirror, not just a guarded
 * one.
 *
 * Deliberately simpler than the real FullCalendar-based command center
 * (1400+ lines, drag/resize, multi-view, cron overlay): a single week
 * view, click-to-edit instead of drag-to-move, no cron overlay, no fake
 * "connected account" chrome — skipping the real hook entirely means there
 * is no connection-status UI to fake in the first place, which is safer
 * than inventing one.
 */
export function DemoCalendar() {
  const t = useTranslations('calendar')
  const locale = useLocale() as Locale
  const events = useDemoCalendarStore((s) => s.events)
  const hasHydrated = useDemoCalendarStore((s) => s.hasHydrated)
  const hydrateIfEmpty = useDemoCalendarStore((s) => s.hydrateIfEmpty)

  const [selectedEventId, setSelectedEventId] = useState<string | null>(null)
  const [newEventOpen, setNewEventOpen] = useState(false)
  const [newEventStart, setNewEventStart] = useState<Date>(new Date())

  useEffect(() => {
    if (hasHydrated) hydrateIfEmpty(locale)
  }, [hasHydrated, hydrateIfEmpty, locale])

  const calendars = useMemo(() => demoCalendars(locale), [locale])
  const monday = useMemo(() => startOfWeek(new Date(), { weekStartsOn: 1 }), [])
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(monday, i)), [monday])

  const workingEvents = hasHydrated ? events : []
  const allDayEvents = workingEvents.filter((e) => e.allDay)
  const timedEvents = workingEvents.filter((e) => !e.allDay)

  const selectedEvent = workingEvents.find((e) => e.id === selectedEventId) ?? null
  const hours = Array.from({ length: GRID_HOURS }, (_, i) => GRID_START_HOUR + i)

  const openNewEvent = (day: Date, hour: number) => {
    const start = new Date(day)
    start.setHours(Math.floor(hour), hour % 1 ? 30 : 0, 0, 0)
    setNewEventStart(start)
    setNewEventOpen(true)
  }

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <DemoBadge />
        <span className="text-sm font-semibold">
          {format(monday, 'MMM d')} – {format(addDays(monday, 6), 'MMM d')}
        </span>
        <button
          type="button"
          onClick={() => openNewEvent(new Date(), 9)}
          className="nav-item ml-auto flex items-center gap-1.5 px-3 py-1.5 text-xs"
        >
          <Plus className="size-3.5" /> {t('newEvent')}
        </button>
      </div>
      <DemoModeHint className="text-xs text-muted" />

      {allDayEvents.length > 0 && (
        <div className="grid grid-cols-[56px_repeat(7,1fr)] gap-1">
          <div />
          {days.map((day) => {
            const dayEvents = allDayEvents.filter((e) => {
              const startIdx = dayIndex(monday, e.start)
              const endIdx = dayIndex(monday, e.end)
              const idx = dayIndex(monday, day.toISOString())
              return idx >= startIdx && idx <= endIdx
            })
            return (
              <div key={day.toISOString()} className="flex flex-col gap-1">
                {dayEvents.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => setSelectedEventId(e.id)}
                    className="truncate rounded px-1.5 py-0.5 text-left text-[11px] font-medium text-white"
                    style={{ background: calendarFor(calendars, e.calendarId)?.color ?? '#8b5cf6' }}
                  >
                    {e.title}
                  </button>
                ))}
              </div>
            )
          })}
        </div>
      )}

      <div className="grid grid-cols-[56px_repeat(7,1fr)] border-b border-border-subtle pb-1">
        <div />
        {days.map((day) => (
          <div key={day.toISOString()} className="px-1 text-center text-xs font-semibold">
            {format(day, 'EEE d')}
          </div>
        ))}
      </div>

      <div className="relative flex-1 overflow-y-auto">
        <div className="grid grid-cols-[56px_repeat(7,1fr)]" style={{ height: `${GRID_HOURS * 48}px` }}>
          <div className="relative">
            {hours.map((h) => (
              <div key={h} className="absolute -translate-y-1/2 text-[10px] text-muted" style={{ top: `${(h - GRID_START_HOUR) * 48}px` }}>
                {h}:00
              </div>
            ))}
          </div>
          {days.map((day, dayIdx) => (
            <div key={day.toISOString()} className="relative border-l border-border-subtle/60">
              {hours.map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => openNewEvent(day, h)}
                  className="absolute w-full border-t border-border-subtle/40 hover:bg-primary/5"
                  style={{ top: `${(h - GRID_START_HOUR) * 48}px`, height: '48px' }}
                  aria-label={t('newEvent')}
                />
              ))}
              {timedEvents
                .filter((e) => dayIndex(monday, e.start) === dayIdx)
                .map((e) => {
                  const start = Math.max(hourOf(e.start), GRID_START_HOUR)
                  const end = Math.min(hourOf(e.end), GRID_END_HOUR)
                  if (end <= GRID_START_HOUR || start >= GRID_END_HOUR) return null
                  const top = (start - GRID_START_HOUR) * 48
                  const height = Math.max((end - start) * 48, 18)
                  const cal = calendarFor(calendars, e.calendarId)
                  return (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => setSelectedEventId(e.id)}
                      className="absolute left-0.5 right-0.5 overflow-hidden rounded px-1.5 py-0.5 text-left text-[11px] font-medium text-white shadow-sm"
                      style={{ top: `${top}px`, height: `${height}px`, background: cal?.color ?? '#8b5cf6' }}
                    >
                      {e.title}
                    </button>
                  )
                })}
            </div>
          ))}
        </div>
      </div>

      {workingEvents.length === 0 && hasHydrated && (
        <p className="px-1 text-xs italic text-muted/60">{t('noEvents')}</p>
      )}

      <DemoEventDetailModal event={selectedEvent} onClose={() => setSelectedEventId(null)} />
      <DemoNewEventModal open={newEventOpen} calendars={calendars} defaultStart={newEventStart} onClose={() => setNewEventOpen(false)} />
    </div>
  )
}
