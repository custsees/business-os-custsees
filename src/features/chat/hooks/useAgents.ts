'use client'
import { useEffect, useState } from 'react'

export interface ChatAgent {
  id: string
  name: string
  description?: string
  model: string
  effort: string
  default: boolean
  /** Visual identity for the agent panel (PRP 22) — undefined ⇒ derive a fallback, see lib/agent-visual.ts. */
  avatar?: string
  color?: string
}

/**
 * Agentes que el usuario ACTUAL puede usar (GET /api/chat/agents, ya filtrado
 * por rol server-side vía src/lib/agent-access.ts). Con 0 o 1 agente visible,
 * el picker no tiene nada que ofrecer — los consumidores deben ocultarse.
 */
export function useAgents() {
  const [agents, setAgents] = useState<ChatAgent[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    fetch('/api/chat/agents')
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return
        setAgents(Array.isArray(data.agents) ? data.agents : [])
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [])

  return { agents, loading }
}
