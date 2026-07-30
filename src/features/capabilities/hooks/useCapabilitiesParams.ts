'use client'

import { useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'

/**
 * Filter/search state for the Skills tab, living in the URL (`?q=`, `?src=`,
 * `?cat=`, `?sort=`, `?item=`) same as `/deck`'s `useDeckParams` — but always
 * keeps `tab=skills` so a filtered link doesn't drop you on Integrations.
 */
export function useCapabilitiesParams() {
  const router = useRouter()
  const params = useSearchParams()

  const setParams = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(params.toString())
      next.set('tab', 'skills')
      for (const [key, value] of Object.entries(patch)) {
        if (value === null || value === '') next.delete(key)
        else next.set(key, value)
      }
      router.replace(`/capabilities?${next.toString()}`, { scroll: false })
    },
    [router, params],
  )

  return { params, setParams }
}
