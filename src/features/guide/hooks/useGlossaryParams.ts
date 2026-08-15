'use client'

import { useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'

/**
 * Search/category filter state for the Glossary tab, living in the URL
 * (`?q=`, `?cat=`) while keeping `tab=glossary` — same idiom as
 * `useCapabilitiesParams`. `/guide` only ever has one tab that needs
 * filter params, so this is a fixed `tab=glossary` rather than a
 * parameterized tab name.
 */
export function useGlossaryParams() {
  const router = useRouter()
  const params = useSearchParams()

  const setParams = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(params.toString())
      next.set('tab', 'glossary')
      for (const [key, value] of Object.entries(patch)) {
        if (value === null || value === '') next.delete(key)
        else next.set(key, value)
      }
      router.replace(`/guide?${next.toString()}`, { scroll: false })
    },
    [router, params],
  )

  return { params, setParams }
}
