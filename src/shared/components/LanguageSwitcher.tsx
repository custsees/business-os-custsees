'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useLocale } from 'next-intl'
import { updateLocale } from '@/actions/auth'
import { LOCALES, type Locale } from '@/i18n/config'

const LOCALE_LABEL: Record<Locale, string> = { es: 'Español', en: 'English' }

export function LanguageSwitcher() {
  const locale = useLocale() as Locale
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  const handleChange = (next: Locale) => {
    if (next === locale) return
    startTransition(async () => {
      await updateLocale(next)
      router.refresh()
    })
  }

  return (
    <div className="flex items-center gap-1.5 rounded-lg border border-border bg-card-hover p-1">
      {LOCALES.map((value) => (
        <button
          key={value}
          type="button"
          onClick={() => handleChange(value)}
          disabled={pending}
          className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors disabled:opacity-40 ${
            value === locale ? 'bg-primary text-white' : 'text-muted hover:text-foreground/85'
          }`}
        >
          {LOCALE_LABEL[value]}
        </button>
      ))}
    </div>
  )
}
