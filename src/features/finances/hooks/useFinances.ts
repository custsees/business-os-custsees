'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import { periodToQuery, DEFAULT_PERIOD, type FinancePeriod } from '../lib/period-client'
import type { FinancesPayload, FinanceRange } from '../types/finances'

/**
 * Periodo GLOBAL: manejarlo recalcula TODA la página (curva, KPIs, runway).
 *
 * PRP 23 lo generalizó de un `FinanceRange` rodante a un `FinancePeriod`
 * (rodante | año | mes | personalizado) y añadió el filtro por cuenta. `range`
 * y `setRange` siguen existiendo como atajo del caso rodante para no reescribir
 * los llamadores que sólo quieren "30d".
 */
export function useFinances(initialPeriod: FinancePeriod = DEFAULT_PERIOD) {
  const t = useTranslations('finances')
  const [data, setData] = useState<FinancesPayload | null>(null)
  const [period, setPeriod] = useState<FinancePeriod>(initialPeriod)
  const [accounts, setAccounts] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Serializado, no el objeto: `period` es un literal nuevo en cada render del
  // padre, y como dependencia de efecto dispararía un fetch por render.
  const query = useMemo(() => {
    const accountsParam = accounts.length > 0 ? `&accounts=${accounts.join(',')}` : ''
    return `${periodToQuery(period)}${accountsParam}`
  }, [period, accounts])

  const fetchData = useCallback(async (qs: string) => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/finanzas?${qs}`, { cache: 'no-store' })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null
        throw new Error(body?.error ?? `Error ${res.status}`)
      }
      setData((await res.json()) as FinancesPayload)
    } catch (e) {
      setError(e instanceof Error ? e.message : t('loadingError'))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    fetchData(query)
  }, [fetchData, query])

  const range: FinanceRange = period.kind === 'rolling' ? period.range : '30d'
  const setRange = useCallback((r: FinanceRange) => setPeriod({ kind: 'rolling', range: r }), [])

  return {
    data,
    period, setPeriod,
    range, setRange,
    accounts, setAccounts,
    loading, error,
    refetch: () => fetchData(query),
  }
}
