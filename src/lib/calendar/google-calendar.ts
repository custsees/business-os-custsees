import { randomUUID } from 'node:crypto'
import type { calendar_v3 } from 'googleapis'
import { createServiceClient } from '@/lib/supabase/service'
import { getGoogleCalendarClient } from '@/lib/calendar/google-oauth'
import {
  OBJECTIVE_CALENDAR_ID,
  getAllowedAccounts,
  getAccountTypeByEmail,
  getAccountsForRole,
} from '@/lib/calendar/config'
import type {
  CalendarAccountType,
  CalendarDeleteInput,
  CalendarEvent,
  CalendarEventInput,
  CalendarEventUpdateInput,
  CalendarSource,
} from '@/features/calendar/types'

async function requireAllowedAccount(accountEmail: string): Promise<void> {
  const allowed = await getAllowedAccounts()
  if (!allowed.includes(accountEmail)) {
    throw new Error(`Unsupported calendar account: ${accountEmail}`)
  }
}

function isSystemCalendar(calendar: calendar_v3.Schema$CalendarListEntry) {
  const id = calendar.id ?? ''
  return id.includes('#holiday') || id.includes('contacts') || Boolean(calendar.summary?.toLowerCase().includes('festivos'))
}

function isEditable(accessRole?: string | null) {
  return accessRole === 'owner' || accessRole === 'writer'
}

function normalizeSource(
  accountEmail: string,
  calendar: calendar_v3.Schema$CalendarListEntry,
  accountTypeByEmail: Record<string, CalendarAccountType>,
): CalendarSource | null {
  if (!calendar.id) return null

  const accountType = accountTypeByEmail[accountEmail] ?? 'personal'
  const system = isSystemCalendar(calendar)
  const accessRole = calendar.accessRole ?? 'reader'
  const selected = calendar.selected !== false && !system

  return {
    id: `${accountEmail}:${calendar.id}`,
    accountEmail,
    accountType,
    googleCalendarId: calendar.id,
    summary: calendar.summary ?? calendar.id,
    description: calendar.description ?? null,
    backgroundColor: calendar.backgroundColor ?? null,
    foregroundColor: calendar.foregroundColor ?? null,
    accessRole,
    timeZone: calendar.timeZone ?? null,
    selected,
    hidden: Boolean(calendar.hidden || system),
    primary: Boolean(calendar.primary || calendar.id === 'primary'),
    editable: isEditable(accessRole),
    syncEnabled: selected,
  }
}

function eventStart(event: calendar_v3.Schema$Event) {
  return event.start?.dateTime ?? event.start?.date ?? ''
}

function eventEnd(event: calendar_v3.Schema$Event) {
  return event.end?.dateTime ?? event.end?.date ?? eventStart(event)
}

function normalizeEvent(accountEmail: string, source: CalendarSource, event: calendar_v3.Schema$Event): CalendarEvent | null {
  const start = eventStart(event)
  if (!event.id || !start || event.status === 'cancelled') return null

  const allDay = !event.start?.dateTime
  const eventType = event.eventType
  const readOnly = !source.editable
  const taskId = event.extendedProperties?.private?.mc_task_id ?? null
  const summary = event.summary || 'Sin titulo'
  const isDailyObjective = OBJECTIVE_CALENDAR_ID !== null &&
    source.googleCalendarId === OBJECTIVE_CALENDAR_ID &&
    (/^objetivo:/i.test(summary) || /definir objetivo del dia/i.test(summary))

  return {
    id: `${accountEmail}:${source.googleCalendarId}:${event.id}`,
    googleEventId: event.id,
    googleCalendarId: source.googleCalendarId,
    accountEmail,
    accountType: source.accountType,
    calendarName: source.summary,
    title: summary,
    description: event.description ?? null,
    location: event.location ?? null,
    start,
    end: eventEnd(event),
    allDay,
    color: isDailyObjective ? '#ffac3d' : source.backgroundColor ?? null,
    textColor: isDailyObjective ? '#1f1300' : source.foregroundColor ?? null,
    editable: source.editable && event.status !== 'cancelled',
    kind: isDailyObjective
      ? 'daily_objective'
      : taskId
      ? 'task_scheduled_block'
      : readOnly
      ? 'read_only'
      : eventType === 'focusTime'
        ? 'focus_time'
        : eventType === 'outOfOffice'
          ? 'out_of_office'
          : eventType === 'workingLocation'
            ? 'working_location'
            : 'google_event',
    status: event.status ?? null,
    htmlLink: event.htmlLink ?? null,
    recurringEventId: event.recurringEventId ?? null,
    originalStart: event.originalStartTime?.dateTime ?? event.originalStartTime?.date ?? null,
    attendees: event.attendees?.filter((a) => a.email).map((a) => ({
      email: a.email!,
      displayName: a.displayName ?? undefined,
      responseStatus: a.responseStatus ?? undefined,
      optional: a.optional ?? undefined,
    })),
    reminders: event.reminders?.overrides?.map((r) => ({ method: (r.method ?? 'popup') as 'popup' | 'email', minutes: r.minutes ?? 0 })),
    recurrence: event.recurrence ?? undefined,
    hangoutLink: event.hangoutLink ?? null,
    taskId,
    raw: event,
  }
}

export async function listCalendarSources(accountEmails?: string[]): Promise<CalendarSource[]> {
  const emails = accountEmails ?? (await getAllowedAccounts())
  const accountTypeByEmail = await getAccountTypeByEmail()

  const responses = await Promise.allSettled(
    emails.map(async (accountEmail) => {
      await requireAllowedAccount(accountEmail)
      const client = await getGoogleCalendarClient(accountEmail)
      const { data } = await client.calendarList.list()
      return (data.items ?? [])
        .map((calendar) => normalizeSource(accountEmail, calendar, accountTypeByEmail))
        .filter((source): source is CalendarSource => source !== null)
    })
  )

  const sources = responses.flatMap((result) => result.status === 'fulfilled' ? result.value : [])
  if (sources.length === 0 && responses.some((result) => result.status === 'rejected')) {
    const firstError = responses.find((result) => result.status === 'rejected')
    throw firstError?.reason instanceof Error ? firstError.reason : new Error('Google Calendar bridge unavailable')
  }

  return sources.sort((a, b) => {
    if (a.accountType !== b.accountType) return a.accountType === 'personal' ? -1 : 1
    if (a.primary !== b.primary) return a.primary ? -1 : 1
    return a.summary.localeCompare(b.summary)
  })
}

export async function listCalendarEvents(params: {
  from: string
  to: string
  accountEmails?: string[]
  calendarIds?: string[]
  role?: string
}) {
  const accountEmails = params.role === 'owner'
    ? (params.accountEmails?.length ? params.accountEmails : await getAllowedAccounts())
    : await getAccountsForRole(params.role)

  const sources = await listCalendarSources(accountEmails)
  const selectedSources = sources.filter((source) => {
    if (params.calendarIds?.length) return params.calendarIds.includes(source.googleCalendarId)
    return source.selected && !source.hidden
  })

  const eventGroups = await Promise.all(
    selectedSources.map(async (source) => {
      const client = await getGoogleCalendarClient(source.accountEmail)
      const { data } = await client.events.list({
        calendarId: source.googleCalendarId,
        timeMin: params.from,
        timeMax: params.to,
        maxResults: 250,
        singleEvents: true,
        orderBy: 'startTime',
      })

      return (data.items ?? [])
        .map((event) => normalizeEvent(source.accountEmail, source, event))
        .filter((event): event is CalendarEvent => event !== null)
    })
  )

  const events = eventGroups.flat().sort((a, b) => a.start.localeCompare(b.start))
  syncMirrorBestEffort({
    sources: selectedSources,
    events,
    from: params.from,
    to: params.to,
  }).catch(() => undefined)

  return { sources, events }
}

function toEventDateTime(value: string, allDay: boolean | undefined): calendar_v3.Schema$EventDateTime {
  return allDay ? { date: value.slice(0, 10) } : { dateTime: value }
}

function buildEventRequestBody(
  input: Partial<CalendarEventInput>,
  options: { includeMeet?: boolean } = {},
): calendar_v3.Schema$Event {
  const body: calendar_v3.Schema$Event = {}
  if (input.title !== undefined) body.summary = input.title
  if (input.start !== undefined) body.start = toEventDateTime(input.start, input.allDay)
  if (input.end !== undefined) body.end = toEventDateTime(input.end, input.allDay)
  if (input.description !== undefined) body.description = input.description
  if (input.location !== undefined) body.location = input.location
  if (input.attendees?.length) body.attendees = input.attendees.map((email) => ({ email }))
  if (input.colorId !== undefined) body.colorId = input.colorId
  if (input.visibility !== undefined) body.visibility = input.visibility
  if (input.transparency !== undefined) body.transparency = input.transparency
  if (input.recurrence?.length) body.recurrence = input.recurrence
  if (input.reminders?.length) {
    body.reminders = { useDefault: false, overrides: input.reminders.map((r) => ({ method: r.method, minutes: r.minutes })) }
  }
  if (input.taskId) body.extendedProperties = { private: { mc_task_id: input.taskId } }
  if (options.includeMeet !== false && input.withMeet) {
    body.conferenceData = {
      createRequest: { requestId: randomUUID(), conferenceSolutionKey: { type: 'hangoutsMeet' } },
    }
  }
  return body
}

/**
 * Google's API has no single-call primitive for recurrenceScope 'future' (split
 * the series at this occurrence). v1 treats 'future' the same as 'single' (patch/
 * delete just the given eventId) — full split-series support (truncate the
 * original RRULE with UNTIL, insert a new series) is a follow-up, not implemented
 * here. Only 'all' gets special handling: resolve to the recurring master first.
 */
async function resolveEventIdForScope(
  client: calendar_v3.Calendar,
  calendarId: string,
  eventId: string,
  scope: CalendarEventUpdateInput['recurrenceScope'],
): Promise<string> {
  if (scope !== 'all') return eventId
  const { data } = await client.events.get({ calendarId, eventId })
  return data.recurringEventId ?? eventId
}

export async function createGoogleCalendarEvent(input: CalendarEventInput): Promise<CalendarEvent | null> {
  await requireAllowedAccount(input.accountEmail)
  const client = await getGoogleCalendarClient(input.accountEmail)
  const requestBody = buildEventRequestBody(input, { includeMeet: true })

  const { data: created } = await client.events.insert({
    calendarId: input.googleCalendarId,
    requestBody,
    sendUpdates: input.sendUpdates ?? 'none',
    conferenceDataVersion: input.withMeet ? 1 : undefined,
  })

  const source = (await listCalendarSources([input.accountEmail])).find((s) => s.googleCalendarId === input.googleCalendarId)
  const event = normalizeEvent(input.accountEmail, source ?? (await fallbackSource(input)), created)
  if (event) await upsertMirrorBestEffort([event])
  return event
}

export async function updateGoogleCalendarEvent(input: CalendarEventUpdateInput): Promise<CalendarEvent | null> {
  await requireAllowedAccount(input.accountEmail)
  const client = await getGoogleCalendarClient(input.accountEmail)
  const eventId = await resolveEventIdForScope(client, input.googleCalendarId, input.eventId, input.recurrenceScope)
  const requestBody = buildEventRequestBody(input, { includeMeet: false })

  const { data: updated } = await client.events.patch({
    calendarId: input.googleCalendarId,
    eventId,
    requestBody,
    sendUpdates: input.sendUpdates ?? 'none',
  })

  const source = (await listCalendarSources([input.accountEmail])).find((s) => s.googleCalendarId === input.googleCalendarId)
  const event = normalizeEvent(input.accountEmail, source ?? (await fallbackSource(input)), updated)
  if (event) await upsertMirrorBestEffort([event])
  return event
}

export async function deleteGoogleCalendarEvent(input: CalendarDeleteInput): Promise<{ ok: true }> {
  await requireAllowedAccount(input.accountEmail)
  const client = await getGoogleCalendarClient(input.accountEmail)
  const eventId = await resolveEventIdForScope(client, input.googleCalendarId, input.eventId, input.recurrenceScope)

  await client.events.delete({
    calendarId: input.googleCalendarId,
    eventId,
    sendUpdates: input.sendUpdates ?? 'none',
  })
  await markMirrorDeletedBestEffort(input)
  return { ok: true }
}

async function fallbackSource(input: { accountEmail: string; googleCalendarId: string }): Promise<CalendarSource> {
  const accountTypeByEmail = await getAccountTypeByEmail()
  return {
    id: `${input.accountEmail}:${input.googleCalendarId}`,
    accountEmail: input.accountEmail,
    accountType: accountTypeByEmail[input.accountEmail] ?? 'personal',
    googleCalendarId: input.googleCalendarId,
    summary: input.googleCalendarId,
    accessRole: 'owner',
    selected: true,
    hidden: false,
    primary: input.googleCalendarId === 'primary',
    editable: true,
    syncEnabled: true,
  }
}

async function upsertMirrorBestEffort(events: CalendarEvent[]) {
  if (events.length === 0) return
  try {
    const service = createServiceClient()
    await upsertMirrorEvents(service, events)
  } catch {
    // Mirror sync must not block Google-backed Calendar usage.
  }
}

async function syncMirrorBestEffort(input: {
  sources: CalendarSource[]
  events: CalendarEvent[]
  from: string
  to: string
}) {
  try {
    const service = createServiceClient()
    await upsertMirrorEvents(service, input.events)
    await pruneMirrorEvents(service, input)
  } catch {
    // Google Calendar remains the source of truth when the mirror cannot sync.
  }
}

async function upsertMirrorEvents(service: ReturnType<typeof createServiceClient>, events: CalendarEvent[]) {
  const rows = events
    .filter((event) => event.googleEventId && event.googleCalendarId)
    .map((event) => ({
      google_event_id: event.googleEventId!,
      title: event.title,
      description: event.description ?? '',
      start_at: event.start,
      end_at: event.end,
      all_day: event.allDay,
      account_type: event.accountType ?? 'personal',
      calendar_id: event.googleCalendarId!,
      calendar_name: event.calendarName ?? event.googleCalendarId!,
      location: event.location ?? '',
      synced_at: new Date().toISOString(),
    }))
  if (rows.length === 0) return
  await service.from('calendar_events').upsert(rows, { onConflict: 'google_event_id,account_type' })
}

function mirrorSourceKey(accountType: CalendarAccountType, calendarId: string) {
  return `${accountType}:${calendarId}`
}

function mirrorCalendarIdsForSource(source: CalendarSource) {
  const ids = new Set([source.googleCalendarId])
  if (source.primary || source.googleCalendarId === source.accountEmail) ids.add('primary')
  return [...ids]
}

function postgrestInList(values: string[]) {
  return `(${values.join(',')})`
}

async function pruneMirrorEvents(
  service: ReturnType<typeof createServiceClient>,
  input: {
    sources: CalendarSource[]
    events: CalendarEvent[]
    from: string
    to: string
  }
) {
  const currentIdsBySource = new Map<string, Set<string>>()

  for (const event of input.events) {
    if (!event.googleEventId || !event.googleCalendarId) continue
    const accountType = event.accountType ?? 'personal'
    const key = mirrorSourceKey(accountType, event.googleCalendarId)
    const ids = currentIdsBySource.get(key) ?? new Set<string>()
    ids.add(event.googleEventId)
    currentIdsBySource.set(key, ids)
  }

  for (const source of input.sources) {
    const currentIds = currentIdsBySource.get(mirrorSourceKey(source.accountType, source.googleCalendarId)) ?? new Set<string>()
    let query = service
      .from('calendar_events')
      .delete()
      .eq('account_type', source.accountType)
      .in('calendar_id', mirrorCalendarIdsForSource(source))
      .lt('start_at', input.to)
      .gt('end_at', input.from)

    if (currentIds.size > 0) {
      query = query.not('google_event_id', 'in', postgrestInList([...currentIds]))
    }

    await query
  }
}

async function markMirrorDeletedBestEffort(input: CalendarDeleteInput) {
  try {
    const accountTypeByEmail = await getAccountTypeByEmail()
    const service = createServiceClient()
    await service
      .from('calendar_events')
      .delete()
      .eq('google_event_id', input.eventId)
      .eq('account_type', accountTypeByEmail[input.accountEmail] ?? 'personal')
  } catch {
    // Best effort only.
  }
}

export async function calendarAccountsForRole(role: string | null): Promise<string[]> {
  return getAccountsForRole(role)
}
