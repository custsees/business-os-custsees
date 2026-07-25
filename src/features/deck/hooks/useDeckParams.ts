'use client'

import { useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'

/**
 * Estado de la Library en la URL (?q=, ?src=, ?cat=, ?sort=, ?item=…) — los
 * filtros sobreviven recargas y los links son compartibles/deep-linkeables
 * (Home → skill concreto, Map → agente concreto).
 */
export function useDeckParams() {
  const router = useRouter()
  const params = useSearchParams()

  const setParams = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(params.toString())
      for (const [key, value] of Object.entries(patch)) {
        if (value === null || value === '') next.delete(key)
        else next.set(key, value)
      }
      const qs = next.toString()
      router.replace(qs ? `/deck?${qs}` : '/deck', { scroll: false })
    },
    [router, params],
  )

  return { params, setParams }
}
