'use client'
import { useTranslations, useLocale } from 'next-intl'
import { formatDate } from '@/lib/format/date'
import type { Locale } from '@/i18n/config'

interface Props {
  date: Date
}

function getLabel(date: Date, t: (key: string) => string, locale: Locale): string {
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const diff = Math.floor((today.getTime() - target.getTime()) / 86_400_000)

  if (diff === 0) return t('today')
  if (diff === 1) return t('yesterday')
  if (diff < 7) {
    return formatDate(target, locale, { weekday: 'long' })
  }
  return formatDate(target, locale, {
    day: 'numeric',
    month: 'long',
    year: now.getFullYear() !== date.getFullYear() ? 'numeric' : undefined,
  })
}

export function DateSeparator({ date }: Props) {
  const t = useTranslations('chat.dateSeparator')
  const locale = useLocale() as Locale
  return (
    <div aria-hidden className="flex items-center justify-center py-2 select-none">
      <span className="px-3 py-1 rounded-lg bg-card-hover text-[11px] text-muted font-medium">
        {getLabel(date, t, locale)}
      </span>
    </div>
  )
}
