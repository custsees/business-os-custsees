'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'

/**
 * Shared "turn on demo mode in Settings" signpost (demo-mode epic, PRP 02).
 * Every surface's empty state — when demo is off and there's nothing real
 * to show — renders this instead of writing its own copy, so the one path
 * back to the switch (epic decision 4: Settings-only, no header control)
 * reads identically everywhere a later PRP adds it (epic PRP 08's own
 * "empty-state signposts" pass).
 */
export function DemoModeHint({ className }: { className?: string }) {
  const t = useTranslations('common.demo')
  return (
    <p className={className}>
      {t.rich('emptyHint', {
        link: (chunks) => (
          <Link href="/settings" className="underline hover:no-underline">
            {chunks}
          </Link>
        ),
      })}
    </p>
  )
}
