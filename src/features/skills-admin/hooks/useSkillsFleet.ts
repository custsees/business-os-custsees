'use client'
import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { ConnectedActionOption, CustomSkillInput, CustomSkillRecord, SkillsFleetHook } from '../types'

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

export function useSkillsFleet(): SkillsFleetHook {
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [skills, setSkills] = useState<CustomSkillRecord[]>([])
  const [availableTools, setAvailableTools] = useState<string[]>([])
  const [availableActions, setAvailableActions] = useState<ConnectedActionOption[]>([])

  const refresh = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const [skillsRes, agentsConfigRes] = await Promise.all([
        authedFetch('/api/settings/skills'),
        authedFetch('/api/settings/agents'),
      ])

      if (skillsRes.ok) {
        const skillsData = await skillsRes.json()
        setSkills(skillsData.skills ?? [])
      }
      if (agentsConfigRes.ok) {
        const agentsData = await agentsConfigRes.json()
        setAvailableTools(agentsData.capabilities?.tools ?? [])
        setAvailableActions(agentsData.capabilities?.actions ?? [])
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando habilidades')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const createSkill = useCallback(async (input: CustomSkillInput) => {
    try {
      const res = await authedFetch('/api/settings/skills', {
        method: 'POST',
        body: JSON.stringify(input),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        return { ok: false, error: data?.error ?? 'Error creando la habilidad' }
      }
      const data = await res.json().catch(() => null)
      await refresh()
      return { ok: true, reloadPending: data?.reloadPending === true }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  }, [refresh])

  const updateSkill = useCallback(async (id: string, input: Partial<CustomSkillInput>) => {
    try {
      const res = await authedFetch(`/api/settings/skills/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        return { ok: false, error: data?.error ?? 'Error actualizando la habilidad' }
      }
      const data = await res.json().catch(() => null)
      await refresh()
      return { ok: true, reloadPending: data?.reloadPending === true }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  }, [refresh])

  const disableSkill = useCallback(async (id: string, hard = false) => {
    try {
      const url = hard ? `/api/settings/skills/${id}?hard=true` : `/api/settings/skills/${id}`
      const res = await authedFetch(url, { method: 'DELETE' })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        return { ok: false, error: data?.error ?? 'Error al deshabilitar/eliminar la habilidad' }
      }
      const data = await res.json().catch(() => null)
      await refresh()
      return { ok: true, reloadPending: data?.reloadPending === true }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  }, [refresh])

  return {
    skills,
    availableTools,
    availableActions,
    isLoading,
    error,
    refresh,
    createSkill,
    updateSkill,
    disableSkill,
  }
}
