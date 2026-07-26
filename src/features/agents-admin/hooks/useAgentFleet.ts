'use client'
import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'

export interface AgentOption {
  value: string
  displayName: string
  description: string
  supportsEffort?: boolean
}

export interface AgentDetail {
  id: string
  name: string
  description?: string
  persona: string
  model: string
  effort: string
  default: boolean
  isActive: boolean
  /** null = unrestricted (no `tools` declared) — distinct from an empty array. */
  tools: string[] | null
  skills: string[] | null
  canDelegateTo: string[]
  visibleToRoles: string[]
  effectiveAllowedTools: string[]
  /** Visual identity in the /chat agent panel (PRP 22) — undefined ⇒ client derives a fallback. */
  avatar?: string
  color?: string
}

export interface AgentCapabilities {
  tools: string[]
  skills: string[]
  agentIds: string[]
}

export interface AgentPatch {
  name?: string
  description?: string
  persona?: string
  model?: string
  effort?: string
  /** Only `true` is accepted — there is no direct way to unset a default, only to assign it elsewhere. */
  default?: true
  /** `null` explicitly clears the field (back to unrestricted/no-skills/no-delegation); omit to leave unchanged. */
  tools?: string[] | null
  skills?: string[] | null
  canDelegateTo?: string[] | null
  visibleToRoles?: string[]
  /** `null` explicitly clears back to the derived fallback; omit to leave unchanged. */
  avatar?: string | null
  color?: string | null
}

export interface AgentCreatePayload {
  id: string
  name: string
  description?: string
  persona?: string
  model: string
  effort: string
  tools?: string[] | null
  skills?: string[] | null
  canDelegateTo?: string[]
  visibleToRoles?: string[]
  avatar?: string
  color?: string
}

type MutationOutcome = { ok: true } | { ok: false; error: string }

async function authedFetch(path: string, init: RequestInit = {}) {
  const supabase = createClient()
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('No session')
  return fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
      ...init.headers,
    },
  })
}

export function useAgentFleet() {
  const [loading, setLoading] = useState(true)
  const [agents, setAgents] = useState<AgentDetail[]>([])
  const [capabilities, setCapabilities] = useState<AgentCapabilities>({ tools: [], skills: [], agentIds: [] })
  const [models, setModels] = useState<AgentOption[]>([])
  const [efforts, setEfforts] = useState<AgentOption[]>([])

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const res = await authedFetch('/api/settings/agents')
      if (!res.ok) return
      const data = await res.json()
      setAgents(data.agents ?? [])
      setCapabilities(data.capabilities ?? { tools: [], skills: [], agentIds: [] })
      setModels(data.models ?? [])
      setEfforts(data.efforts ?? [])
    } catch {
      // tab just shows an empty state on failure
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const updateAgent = useCallback(async (id: string, patch: AgentPatch): Promise<MutationOutcome> => {
    try {
      const res = await authedFetch(`/api/settings/agents/${id}`, { method: 'PATCH', body: JSON.stringify(patch) })
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        return { ok: false, error: body?.error ?? 'No se pudo actualizar el agente' }
      }
      await refresh()
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  }, [refresh])

  const createAgent = useCallback(async (payload: AgentCreatePayload): Promise<MutationOutcome> => {
    try {
      const res = await authedFetch('/api/settings/agents', { method: 'POST', body: JSON.stringify(payload) })
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        return { ok: false, error: body?.error ?? 'No se pudo crear el agente' }
      }
      await refresh()
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  }, [refresh])

  const disableAgent = useCallback(async (id: string): Promise<MutationOutcome> => {
    try {
      const res = await authedFetch(`/api/settings/agents/${id}`, { method: 'DELETE' })
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        return { ok: false, error: body?.error ?? 'No se pudo deshabilitar el agente' }
      }
      await refresh()
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  }, [refresh])

  return { loading, agents, capabilities, models, efforts, refresh, updateAgent, createAgent, disableAgent }
}
