import { createElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextIntlClientProvider } from 'next-intl'
import en from '@/messages/en.json'
import { ScheduleBuilder } from './ScheduleBuilder'
import { DEFAULT_SCHEDULE_DRAFT, parseScheduleExpression, scheduleExpression, type ScheduleDraft } from '../lib/schedule-builder'

function render(value: ScheduleDraft) {
  return renderToStaticMarkup(createElement(
    NextIntlClientProvider,
    { locale: 'en', messages: en, children: createElement(ScheduleBuilder, { value, onChange: vi.fn(), timeZone: 'America/Chicago' }) },
  ))
}

describe('ScheduleBuilder state disclosure and schedule round-trips', () => {
  it('keeps Advanced controls hidden in the plain-language default path', () => {
    const html = render(DEFAULT_SCHEDULE_DRAFT)
    expect(html).toContain('Weekdays')
    expect(html).toContain('type="time"')
    expect(html).not.toContain('placeholder="*/30 * * * *"')
    expect(html).toContain('America/Chicago')
  })

  it('discloses the Advanced expression field only for custom schedules and announces invalid input', () => {
    const valid = render({ ...DEFAULT_SCHEDULE_DRAFT, preset: 'custom', custom: '*/30 * * * *' })
    const invalid = render({ ...DEFAULT_SCHEDULE_DRAFT, preset: 'custom', custom: 'invalid cron' })
    expect(valid).toContain('placeholder="*/30 * * * *"')
    expect(valid).not.toContain('type="time"')
    expect(valid).toContain('*/30 * * * *')
    expect(invalid).toContain('Enter a valid five-part cron expression')
  })

  it.each([
    [{ ...DEFAULT_SCHEDULE_DRAFT, preset: 'daily', time: '16:00' }, '0 16 * * *'],
    [{ ...DEFAULT_SCHEDULE_DRAFT, preset: 'weekdays', time: '09:30' }, '30 9 * * 1-5'],
    [{ ...DEFAULT_SCHEDULE_DRAFT, preset: 'weekly', weekday: 5, time: '16:00' }, '0 16 * * 5'],
    [{ ...DEFAULT_SCHEDULE_DRAFT, preset: 'monthly', dayOfMonth: 15, time: '08:00' }, '0 8 15 * *'],
    [{ ...DEFAULT_SCHEDULE_DRAFT, preset: 'custom', custom: '*/15 * * * *' }, '*/15 * * * *'],
  ] as const)('round-trips an editable %o schedule', (draft, expression) => {
    expect(scheduleExpression(draft)).toBe(expression)
    expect(scheduleExpression(parseScheduleExpression(expression))).toBe(expression)
  })
})
