'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Trash2 } from 'lucide-react'
import { Modal } from '@/shared/components/Modal'
import { useDemoCalendarStore } from './store'
import type { DemoCalendarSource, DemoEvent } from './data'

function toLocalInput(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function fromLocalInput(value: string): string {
  return new Date(value).toISOString()
}

/** Detail/edit view for an existing demo event (demo-mode epic, PRP 05).
 * Every mutation goes through `useDemoCalendarStore`'s own actions — see
 * `store.ts`'s header comment for why that never reaches Google or the
 * real mirror. */
export function DemoEventDetailModal({
  event,
  onClose,
}: {
  event: DemoEvent | null
  onClose: () => void
}) {
  const te = useTranslations('calendar.eventEditor')
  const td = useTranslations('calendar.demo')
  const updateEvent = useDemoCalendarStore((s) => s.updateEvent)
  const removeEvent = useDemoCalendarStore((s) => s.removeEvent)

  const [title, setTitle] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')

  useEffect(() => {
    setTitle(event?.title ?? '')
    setStart(event ? toLocalInput(event.start) : '')
    setEnd(event ? toLocalInput(event.end) : '')
  }, [event])

  if (!event) return null

  const commitTitle = () => {
    const trimmed = title.trim()
    if (trimmed && trimmed !== event.title) updateEvent(event.id, { title: trimmed })
  }
  const commitTimes = () => {
    if (event.allDay) return
    const nextStart = fromLocalInput(start)
    const nextEnd = fromLocalInput(end)
    if (nextStart !== event.start || nextEnd !== event.end) updateEvent(event.id, { start: nextStart, end: nextEnd })
  }

  return (
    <Modal open onClose={onClose} title={te('editEvent')}>
      <div className="flex flex-col gap-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-muted">{td('titleLabel')}</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={commitTitle}
            className="w-full rounded-lg border border-border-subtle bg-card px-3 py-2 text-sm"
          />
        </div>
        {!event.allDay && (
          <div className="flex gap-3">
            <div className="flex-1">
              <label className="mb-1 block text-xs font-medium text-muted">{te('start')}</label>
              <input
                type="datetime-local"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                onBlur={commitTimes}
                className="w-full rounded-lg border border-border-subtle bg-card px-3 py-2 text-sm"
              />
            </div>
            <div className="flex-1">
              <label className="mb-1 block text-xs font-medium text-muted">{te('end')}</label>
              <input
                type="datetime-local"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                onBlur={commitTimes}
                className="w-full rounded-lg border border-border-subtle bg-card px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}
        {event.location && <p className="text-xs text-muted">{event.location}</p>}
        {event.description && <p className="text-sm">{event.description}</p>}
        <button
          type="button"
          onClick={() => { removeEvent(event.id); onClose() }}
          className="flex items-center justify-center gap-1.5 self-start rounded-lg border border-error/30 px-3 py-1.5 text-xs font-medium text-error hover:bg-error/10"
        >
          <Trash2 className="size-3.5" /> {te('delete')}
        </button>
        <div className="flex justify-end">
          <button type="button" onClick={onClose} className="nav-item px-3 py-1.5 text-xs">
            {te('close')}
          </button>
        </div>
      </div>
    </Modal>
  )
}

/** "New event" form (demo-mode epic, PRP 05) — creates directly into
 * `useDemoCalendarStore`, same write-sealing guarantee as the detail
 * modal above. */
export function DemoNewEventModal({
  open,
  calendars,
  defaultStart,
  onClose,
}: {
  open: boolean
  calendars: DemoCalendarSource[]
  defaultStart: Date
  onClose: () => void
}) {
  const tc = useTranslations('common')
  const t = useTranslations('calendar')
  const te = useTranslations('calendar.eventEditor')
  const td = useTranslations('calendar.demo')
  const addEvent = useDemoCalendarStore((s) => s.addEvent)

  const [title, setTitle] = useState('')
  const [calendarId, setCalendarId] = useState(calendars[0]?.id ?? '')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')

  useEffect(() => {
    if (!open) return
    const s = new Date(defaultStart)
    const e = new Date(defaultStart.getTime() + 60 * 60 * 1000)
    setStart(toLocalInput(s.toISOString()))
    setEnd(toLocalInput(e.toISOString()))
    setTitle('')
    setCalendarId(calendars[0]?.id ?? '')
  }, [open, defaultStart, calendars])

  const submit = () => {
    const trimmed = title.trim()
    if (!trimmed || !calendarId || !start || !end) return
    addEvent({
      title: trimmed,
      description: null,
      location: null,
      calendarId,
      start: fromLocalInput(start),
      end: fromLocalInput(end),
      allDay: false,
    })
    onClose()
  }

  return (
    <Modal open={open} onClose={onClose} title={t('newEvent')}>
      <div className="flex flex-col gap-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-muted">{td('titleLabel')}</label>
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') submit() }}
            className="w-full rounded-lg border border-border-subtle bg-card px-3 py-2 text-sm"
          />
        </div>
        <div className="flex gap-3">
          <div className="flex-1">
            <label className="mb-1 block text-xs font-medium text-muted">{te('start')}</label>
            <input
              type="datetime-local"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              className="w-full rounded-lg border border-border-subtle bg-card px-3 py-2 text-sm"
            />
          </div>
          <div className="flex-1">
            <label className="mb-1 block text-xs font-medium text-muted">{te('end')}</label>
            <input
              type="datetime-local"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              className="w-full rounded-lg border border-border-subtle bg-card px-3 py-2 text-sm"
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-muted">{te('calendar')}</label>
          <select
            value={calendarId}
            onChange={(e) => setCalendarId(e.target.value)}
            className="w-full rounded-lg border border-border-subtle bg-card px-3 py-2 text-sm"
          >
            {calendars.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="nav-item px-3 py-1.5 text-xs">
            {tc('cancel')}
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!title.trim()}
            className="nav-item nav-item-active px-3 py-1.5 text-xs disabled:opacity-50"
          >
            {te('createEvent')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
