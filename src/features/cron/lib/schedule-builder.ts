export type SchedulePreset = 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'custom'

export interface ScheduleDraft {
  preset: SchedulePreset
  time: string
  weekday: number
  dayOfMonth: number
  custom: string
}

export const DEFAULT_SCHEDULE_DRAFT: ScheduleDraft = { preset: 'weekdays', time: '09:00', weekday: 1, dayOfMonth: 1, custom: '' }

function parseTime(value: string): { hour: number; minute: number } | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value)
  if (!match) return null
  const hour = Number(match[1]); const minute = Number(match[2])
  return hour >= 0 && hour < 24 && minute >= 0 && minute < 60 ? { hour, minute } : null
}

export function isValidCronExpression(value: string): boolean {
  const fields = value.trim().split(/\s+/)
  if (fields.length !== 5 || !fields.every((field) => /^[\d*/,-]+$/.test(field))) return false
  const [minute, hour, day, month, weekday] = fields
  const within = (field: string, max: number, min = 0) => !/^\d+$/.test(field) || (Number(field) >= min && Number(field) <= max)
  return within(minute, 59) && within(hour, 23) && within(day, 31, 1) && within(month, 12, 1) && within(weekday, 7)
}

export function scheduleExpression(draft: ScheduleDraft): string | null {
  const time = parseTime(draft.time)
  if (!time) return null
  if (draft.preset === 'custom') return isValidCronExpression(draft.custom) ? draft.custom.trim() : null
  if (draft.preset === 'daily') return `${time.minute} ${time.hour} * * *`
  if (draft.preset === 'weekdays') return `${time.minute} ${time.hour} * * 1-5`
  if (draft.preset === 'weekly') return `${time.minute} ${time.hour} * * ${draft.weekday}`
  if (!Number.isInteger(draft.dayOfMonth) || draft.dayOfMonth < 1 || draft.dayOfMonth > 31) return null
  return `${time.minute} ${time.hour} ${draft.dayOfMonth} * *`
}

export function parseScheduleExpression(expression: string): ScheduleDraft {
  const fields = expression.trim().split(/\s+/)
  if (fields.length !== 5 || !isValidCronExpression(expression)) return { ...DEFAULT_SCHEDULE_DRAFT, preset: 'custom', custom: expression }
  const [minute, hour, day, _month, weekday] = fields
  const parsedTime = /^\d+$/.test(minute) && /^\d+$/.test(hour) ? parseTime(`${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`) : null
  if (!parsedTime) return { ...DEFAULT_SCHEDULE_DRAFT, preset: 'custom', custom: expression }
  const time = `${String(parsedTime.hour).padStart(2, '0')}:${String(parsedTime.minute).padStart(2, '0')}`
  if (day === '*' && weekday === '*') return { ...DEFAULT_SCHEDULE_DRAFT, preset: 'daily', time }
  if (day === '*' && weekday === '1-5') return { ...DEFAULT_SCHEDULE_DRAFT, preset: 'weekdays', time }
  if (day === '*' && /^\d$/.test(weekday)) return { ...DEFAULT_SCHEDULE_DRAFT, preset: 'weekly', time, weekday: Number(weekday) }
  if (/^\d+$/.test(day) && weekday === '*') return { ...DEFAULT_SCHEDULE_DRAFT, preset: 'monthly', time, dayOfMonth: Number(day) }
  return { ...DEFAULT_SCHEDULE_DRAFT, preset: 'custom', custom: expression }
}

/** A safe, plain-language fallback for summaries outside the localized UI. */
export function describeSchedule(draft: ScheduleDraft): string | null {
  const expression = scheduleExpression(draft)
  if (!expression) return null
  if (draft.preset === 'daily') return `Every day at ${draft.time}`
  if (draft.preset === 'weekdays') return `Every weekday at ${draft.time}`
  if (draft.preset === 'weekly') return `Every week on day ${draft.weekday} at ${draft.time}`
  if (draft.preset === 'monthly') return `Every month on day ${draft.dayOfMonth} at ${draft.time}`
  return `Custom schedule: ${expression}`
}
