'use client'

import { useTranslations } from 'next-intl'
import type { ScheduleDraft } from '../lib/schedule-builder'
import { scheduleExpression } from '../lib/schedule-builder'

export function ScheduleBuilder({ value, onChange, timeZone }: { value: ScheduleDraft; onChange: (value: ScheduleDraft) => void; timeZone?: string | null }) {
  const t = useTranslations('ops.cronJobs.scheduleBuilder')
  const expression = scheduleExpression(value)
  return <div className="space-y-2">
    <div className="grid grid-cols-2 gap-2"><label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('repeat')}<select value={value.preset} onChange={(event) => onChange({ ...value, preset: event.target.value as ScheduleDraft['preset'] })} className="mt-1 block w-full rounded-lg border border-border-subtle bg-card/60 px-2.5 py-1.5 text-xs text-foreground"><option value="daily">{t('daily')}</option><option value="weekdays">{t('weekdays')}</option><option value="weekly">{t('weekly')}</option><option value="monthly">{t('monthly')}</option><option value="custom">{t('advanced')}</option></select></label>
      {value.preset !== 'custom' && <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('time')}<input type="time" value={value.time} onChange={(event) => onChange({ ...value, time: event.target.value })} className="mt-1 block w-full rounded-lg border border-border-subtle bg-card/60 px-2.5 py-1.5 text-xs text-foreground" /></label>}</div>
    {value.preset === 'weekly' && <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('day')}<select value={value.weekday} onChange={(event) => onChange({ ...value, weekday: Number(event.target.value) })} className="mt-1 block w-full rounded-lg border border-border-subtle bg-card/60 px-2.5 py-1.5 text-xs text-foreground">{[t('sunday'), t('monday'), t('tuesday'), t('wednesday'), t('thursday'), t('friday'), t('saturday')].map((day, index) => <option key={day} value={index}>{day}</option>)}</select></label>}
    {value.preset === 'monthly' && <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('dayOfMonth')}<input type="number" min={1} max={31} value={value.dayOfMonth} onChange={(event) => onChange({ ...value, dayOfMonth: Number(event.target.value) })} className="mt-1 block w-full rounded-lg border border-border-subtle bg-card/60 px-2.5 py-1.5 text-xs text-foreground" /></label>}
    {value.preset === 'custom' && <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('advanced')}<input value={value.custom} onChange={(event) => onChange({ ...value, custom: event.target.value })} placeholder="*/30 * * * *" className="mt-1 block w-full rounded-lg border border-border-subtle bg-card/60 px-2.5 py-1.5 font-mono text-xs text-foreground" /></label>}
    <p className="text-[11px] text-muted">{expression ? `${t('summary')}: ${expression}` : t('invalid')}</p>
    <p className="text-[10px] text-muted" aria-live="polite">{timeZone ? t('timezone', { timeZone }) : t('timezoneLoading')}</p>
  </div>
}
