'use client'
import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { SafeAgentEquipment, SafeAgentEquipmentConnection } from '@/lib/mcp-connections/types'
import type { ComputedEquipmentSave } from '../lib/agent-equipment-selection'

export interface AgentOption {
  value: string
  displayName: string
  description: string
  supportsEffort?: boolean
  /** 'curated' = tiene copy propia; 'discovered' = lo trajo el descubrimiento en vivo y aún no está curado (PRP 26). */
  origin?: 'curated' | 'discovered'
  /** Generación anterior — sigue siendo elegible, pero no se recomienda para agentes nuevos. */
  legacy?: boolean
}

export interface AgentDetail {
  id: string
  name: string
  description?: string
  persona: string
  model: string
  effort: string
  category?: string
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
  /** Autonomy mode this agent runs in (autonomy-family-mode PRP 06).
   * `null` = every mode, which is what every pre-existing agent carries —
   * NOT "unset/unknown". See 20260804010000_agent_fleet_mode.sql. */
  mode: 'business' | 'family' | null
  /** Catalog blueprint ids this agent is built from (agent-blueprint-
   * taxonomy PRP 03). `null`/empty = not declared — coverage on /autonomia
   * falls back to a fuzzy suggestion instead of derived fact. */
  blueprintIds: string[] | null
  customActionIds: string[] | null
  /** mcp_connections slugs (any provider, dapta-mcp-integration PRP 01 — was mcp-app-connections PRP 05) this agent is explicitly granted — read-only here; managed from Capabilities → MCP's action modal, not from this editor. */
  mcpConnectionIds: string[] | null
}

export interface BlueprintOption {
  id: string
  name: string
}

export interface ToolCategoryOption {
  id: string
  label: string
  tools: string[]
}

export interface AgentCapabilities {
  tools: string[]
  toolCategories?: ToolCategoryOption[]
  skills: string[]
  agentIds: string[]
  /** Both catalogs, always — a `mode`-less agent (the default) can be built
   * from either. Absent entirely if the response predates PRP 03. */
  blueprints?: { business: BlueprintOption[]; family: BlueprintOption[] }
  actions?: { id: string; name: string; provider: string; active: boolean }[]
}

/** Estado del descubrimiento en vivo del catálogo de modelos (PRP 26). */
export interface ModelDiscoveryStatus {
  /** true = el daemon SÍ intentó preguntarle a Anthropic (con o sin éxito). false = nunca se intentó (sin API key). */
  ran: boolean
  error: string | null
  fetchedAt: string | null
  /** Cuántos modelos entraron al catálogo solo por descubrimiento (no estaban curados). */
  newCount: number
}

export interface AgentPatch {
  name?: string
  description?: string
  persona?: string
  model?: string
  effort?: string
  category?: string | null
  /** Only `true` is accepted — there is no direct way to unset a default, only to assign it elsewhere. */
  default?: true
  /** Only `true` is accepted — the only way to un-set is DELETE (soft-disable).
   * Added by agent-blueprint-hiring-flow PRP 02: before this, PATCH had no
   * path back to active at all, and DELETE is the only thing that flips it
   * false — a hire draft (is_active: false from PRP 01) had no way to ever
   * become active. */
  isActive?: true
  /** `null` explicitly clears the field (back to unrestricted/no-skills/no-delegation); omit to leave unchanged. */
  tools?: string[] | null
  skills?: string[] | null
  canDelegateTo?: string[] | null
  visibleToRoles?: string[]
  /** `null` explicitly clears back to the derived fallback; omit to leave unchanged. */
  avatar?: string | null
  color?: string | null
  /** `null` clears back to "not declared"; omit to leave unchanged. */
  blueprintIds?: string[] | null
  customActionIds?: string[] | null
}

export interface AgentCreatePayload {
  id: string
  name: string
  description?: string
  persona?: string
  model: string
  effort: string
  category?: string
  tools?: string[] | null
  skills?: string[] | null
  canDelegateTo?: string[]
  visibleToRoles?: string[]
  avatar?: string
  color?: string
  blueprintIds?: string[] | null
  customActionIds?: string[] | null
}

/** Which blueprints a picker should offer for a given agent mode — that
 * catalog only if the agent is mode-scoped, both (deduped, since a business
 * and a family id can never collide) if it runs in every mode. */
export function blueprintOptionsForMode(
  blueprints: AgentCapabilities['blueprints'],
  mode: 'business' | 'family' | null,
): BlueprintOption[] {
  if (!blueprints) return []
  if (mode) return blueprints[mode]
  return [...blueprints.business, ...blueprints.family]
}

export type MutationOutcome = { ok: true; reloadPending?: boolean } | { ok: false; error: string }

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
  const [capabilities, setCapabilities] = useState<AgentCapabilities>({ tools: [], skills: [], agentIds: [], blueprints: { business: [], family: [] } })
  const [models, setModels] = useState<AgentOption[]>([])
  const [efforts, setEfforts] = useState<AgentOption[]>([])
  const [discovery, setDiscovery] = useState<ModelDiscoveryStatus>({ ran: false, error: null, fetchedAt: null, newCount: 0 })
  const [refreshingModels, setRefreshingModels] = useState(false)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const res = await authedFetch('/api/settings/agents')
      if (!res.ok) return
      const data = await res.json()
      setAgents(data.agents ?? [])
      setCapabilities(data.capabilities ?? { tools: [], skills: [], agentIds: [], blueprints: { business: [], family: [] } })
      setModels(data.models ?? [])
      setEfforts(data.efforts ?? [])
      setDiscovery(data.discovery ?? { ran: false, error: null, fetchedAt: null, newCount: 0 })
    } catch {
      // tab just shows an empty state on failure
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  // "Buscar modelos nuevos" — fuerza al daemon a ignorar su cache de 6h y
  // volver a preguntarle a Anthropic. No dispara un refresh() completo de la
  // flota (los agentes ya guardados no cambian), solo refresca el catálogo.
  const refreshModels = useCallback(async () => {
    setRefreshingModels(true)
    try {
      const res = await authedFetch('/api/settings/agents/models/refresh', { method: 'POST' })
      if (!res.ok) return
      const data = await res.json()
      setModels(data.models ?? [])
      setDiscovery(data.discovery ?? { ran: false, error: null, fetchedAt: null, newCount: 0 })
    } catch {
      // el botón simplemente deja de girar; discovery.error ya cuenta la historia real
    } finally {
      setRefreshingModels(false)
    }
  }, [])

  const updateAgent = useCallback(async (id: string, patch: AgentPatch): Promise<MutationOutcome> => {
    try {
      const res = await authedFetch(`/api/settings/agents/${id}`, { method: 'PATCH', body: JSON.stringify(patch) })
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        return { ok: false, error: body?.error ?? 'No se pudo actualizar el agente' }
      }
      const body = await res.json().catch(() => null)
      await refresh()
      return { ok: true, reloadPending: body?.reloadPending === true }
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
      const body = await res.json().catch(() => null)
      await refresh()
      return { ok: true, reloadPending: body?.reloadPending === true }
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
      const body = await res.json().catch(() => null)
      await refresh()
      return { ok: true, reloadPending: body?.reloadPending === true }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  }, [refresh])

  // agent-blueprint-hiring-flow PRP 02 — the review screen's Activate action.
  const activateAgent = useCallback((id: string) => updateAgent(id, { isActive: true }), [updateAgent])

  // agent-blueprint-hiring-flow PRP 02 — "Discard" on a never-activated hire
  // draft; also reused by AgentDetailModal's "Delete permanently" for any
  // disabled, non-default agent. Hard-deletes (see [id]/route.ts's
  // `?hard=true` branch and its own safety predicate — isDiscardableDraft()
  // + a zero-chat_sessions check — enforced server-side regardless of which
  // caller hits this) rather than disableAgent's soft-delete, which would be
  // a no-op that looks like success on a row that's already is_active: false.
  const discardDraft = useCallback(async (id: string): Promise<MutationOutcome> => {
    try {
      const res = await authedFetch(`/api/settings/agents/${id}?hard=true`, { method: 'DELETE' })
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        return { ok: false, error: body?.error ?? 'No se pudo eliminar el borrador' }
      }
      const body = await res.json().catch(() => null)
      await refresh()
      return { ok: true, reloadPending: body?.reloadPending === true }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  }, [refresh])

  // agent-mcp-equipment PRP 03 — the create form's picker (no agent id yet)
  // reads the plain connection catalog; the hire/review screen and the
  // detail editor read one agent's actual standing via fetchAgentEquipment.
  // Deliberately NOT routed through updateAgent/PATCH: that endpoint has no
  // field that can add-one/narrow/revoke mcp_connection_ids without
  // replacing it wholesale, and the real per-connection semantics
  // (concurrency-safe against the configuration modal's own full-replace
  // save) live server side (src/lib/mcp-connections/repository.ts).
  const fetchEquipmentCatalog = useCallback(async (): Promise<{ ok: true; connections: SafeAgentEquipmentConnection[] } | { ok: false; error: string }> => {
    try {
      const res = await authedFetch('/api/settings/agents/equipment-catalog')
      const body = await res.json().catch(() => null)
      if (!res.ok) return { ok: false, error: body?.error ?? 'No se pudo cargar el catálogo de conexiones' }
      return { ok: true, connections: body.connections as SafeAgentEquipmentConnection[] }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  }, [])

  const fetchAgentEquipment = useCallback(async (agentId: string): Promise<{ ok: true; equipment: SafeAgentEquipment } | { ok: false; error: string }> => {
    try {
      const res = await authedFetch(`/api/settings/agents/${agentId}/equipment`)
      const body = await res.json().catch(() => null)
      if (!res.ok) return { ok: false, error: body?.error ?? 'No se pudo cargar el equipo del agente' }
      return { ok: true, equipment: body as SafeAgentEquipment }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  }, [])

  const saveAgentEquipment = useCallback(async (agentId: string, save: ComputedEquipmentSave, memberExposureAcknowledged: boolean): Promise<MutationOutcome> => {
    if (save.connections.length === 0 && save.revoke.length === 0) return { ok: true }
    try {
      const res = await authedFetch(`/api/settings/agents/${agentId}/equipment`, {
        method: 'PUT',
        body: JSON.stringify({ ...save, memberExposureAcknowledged }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        return { ok: false, error: body?.error ?? 'No se pudo guardar el equipo del agente' }
      }
      await refresh()
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  }, [refresh])

  return {
    loading, agents, capabilities, models, efforts, discovery, refreshingModels, refresh, refreshModels,
    updateAgent, createAgent, disableAgent, activateAgent, discardDraft,
    fetchEquipmentCatalog, fetchAgentEquipment, saveAgentEquipment,
  }
}
