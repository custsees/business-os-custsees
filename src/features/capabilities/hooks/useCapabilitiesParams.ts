'use client'

import { useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'

/**
 * Filter/search state for tabs in Capabilities (Skills, Agents, etc.),
 * living in the URL (`?q=`, `?status=`, `?sort=`, `?item=`) same as
 * `/deck`'s `useDeckParams` — while keeping `tab=<tabName>` so a filtered
 * link maintains the active tab.
 */
export function useCapabilitiesParams(tabName: string = 'skills') {
  const router = useRouter()
  const params = useSearchParams()

  const setParams = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(params.toString())
      const activeTab = params.get('tab') ?? tabName
      next.set('tab', activeTab)
      for (const [key, value] of Object.entries(patch)) {
        if (value === null || value === '') next.delete(key)
        else next.set(key, value)
      }
      router.replace(`/capabilities?${next.toString()}`, { scroll: false })
    },
    [router, params, tabName],
  )

  return { params, setParams }
}

