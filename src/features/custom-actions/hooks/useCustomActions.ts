'use client'

import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { actionOperationStatusFromResponse, type ActionOperationStatus } from '../lib/operation-status'
import type { SafeCustomActionDetail } from '../types'

export interface CustomActionsState {
  actions: SafeCustomActionDetail[]
  credentialReady: boolean
  daemonReachable: boolean
  loading: boolean
  error: string | null
  operationStatus: ActionOperationStatus | null
}

async function authedFetch(path: string, init: RequestInit = {}) {
  const { data: { session } } = await createClient().auth.getSession()
  if (!session) throw new Error('unauthorized')
  return fetch(path, { ...init, headers: { 'content-type': 'application/json', authorization: `Bearer ${session.access_token}`, ...init.headers } })
}

export function useCustomActions() {
  const [state, setState] = useState<CustomActionsState>({ actions: [], credentialReady: false, daemonReachable: false, loading: true, error: null, operationStatus: null })
  const refresh = useCallback(async () => {
    setState((current) => ({ ...current, loading: true, error: null }))
    try {
      const response = await authedFetch('/api/settings/actions')
      const body = await response.json().catch(() => null)
      if (!response.ok) throw new Error(body?.error ?? 'actions_unavailable')
      setState((current) => ({ actions: body.actions ?? [], credentialReady: Boolean(body.credentialReady), daemonReachable: Boolean(body.daemonReachable), loading: false, error: null, operationStatus: current.operationStatus }))
    } catch (error) {
      setState((current) => ({ ...current, loading: false, error: error instanceof Error ? error.message : 'actions_unavailable' }))
    }
  }, [])
  useEffect(() => { void refresh() }, [refresh])

  const captureOperationStatus = useCallback((response: Response, result: Record<string, unknown> | null) => {
    const status = actionOperationStatusFromResponse(response.status, result)
    setState((current) => ({ ...current, operationStatus: status }))
  }, [])

  const test = useCallback(async (id: string, payload: { definitionVersion: number; sampleArgs: Record<string, string | number | boolean>; invocationId: string }) => {
    const response = await authedFetch(`/api/settings/actions/${id}/test`, { method: 'POST', body: JSON.stringify({ ...payload, confirmedRealEffect: true }) })
    const result = await response.json().catch(() => null) as Record<string, unknown> | null
    captureOperationStatus(response, result)
    await refresh()
    return { response, result }
  }, [captureOperationStatus, refresh])
  const activate = useCallback(async (id: string, payload: { definitionVersion: number; directAgentIds: string[]; memberExposureAcknowledged: boolean; idempotencyKey: string }) => {
    const response = await authedFetch(`/api/settings/actions/${id}/activate`, { method: 'POST', body: JSON.stringify(payload) })
    const result = await response.json().catch(() => null) as Record<string, unknown> | null
    captureOperationStatus(response, result)
    await refresh()
    return { response, result }
  }, [captureOperationStatus, refresh])
  const disable = useCallback(async (id: string) => {
    const response = await authedFetch(`/api/settings/actions/${id}`, { method: 'DELETE' })
    const result = await response.json().catch(() => null) as Record<string, unknown> | null
    captureOperationStatus(response, result)
    await refresh()
    return { response, result }
  }, [captureOperationStatus, refresh])
  const revoke = useCallback(async (id: string, expectedDefinitionVersion: number) => {
    const response = await authedFetch(`/api/settings/actions/${id}/revoke`, { method: 'POST', body: JSON.stringify({ expectedDefinitionVersion }) })
    const result = await response.json().catch(() => null) as Record<string, unknown> | null
    captureOperationStatus(response, result)
    await refresh()
    return { response, result }
  }, [captureOperationStatus, refresh])
  const remove = useCallback(async (id: string) => {
    const response = await authedFetch(`/api/settings/actions/${id}?hard=true`, { method: 'DELETE' })
    const result = await response.json().catch(() => null) as Record<string, unknown> | null
    captureOperationStatus(response, result)
    await refresh()
    return { response, result }
  }, [captureOperationStatus, refresh])
  return { ...state, refresh, test, activate, disable, revoke, remove }
}
