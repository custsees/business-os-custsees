'use client'

import { useCallback } from 'react'
import type { DaptaDiscoveredToolView, DaptaPackView, SafeMcpConnection } from '../types'

export interface DaptaConfigurationLoad {
  connection: SafeMcpConnection
  tools: DaptaDiscoveredToolView[]
  packs: DaptaPackView[]
  defaultAllowedTools: string[]
}

export interface SaveDaptaConfigurationPayload {
  allowedTools: string[]
  agentIds: string[]
  definitionVersion: number
  writeAcknowledged: boolean
  directEffectAcknowledged: boolean
  sensitiveReadAcknowledged: boolean
  memberExposureAcknowledged: boolean
}

export type SaveDaptaConfigurationResult =
  | { ok: true; connection: SafeMcpConnection }
  | { ok: false; error: string }

/**
 * GET/PUT for the Dapta configuration modal (PRP 03) — mirrors
 * useComposioConnection's `saveActions` shape, but Dapta's read is a single
 * bundled endpoint (tools + packs + connection + defaults) rather than
 * AppActionsModal's two parallel fetches, since there is exactly one Dapta
 * connection to load.
 */
export function useDaptaConfiguration() {
  const load = useCallback(async (): Promise<{ ok: true; data: DaptaConfigurationLoad } | { ok: false; error: string }> => {
    try {
      const res = await fetch('/api/mcp/providers/dapta/tools', { cache: 'no-store' })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data) {
        return { ok: false, error: (data?.error as string | undefined) ?? 'errorGeneric' }
      }
      return { ok: true, data: data as DaptaConfigurationLoad }
    } catch {
      return { ok: false, error: 'errorGeneric' }
    }
  }, [])

  const save = useCallback(async (payload: SaveDaptaConfigurationPayload): Promise<SaveDaptaConfigurationResult> => {
    try {
      const res = await fetch('/api/mcp/providers/dapta/configuration', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.connection) {
        return { ok: false, error: (data?.error as string | undefined) ?? 'errorGeneric' }
      }
      return { ok: true, connection: data.connection as SafeMcpConnection }
    } catch {
      return { ok: false, error: 'errorGeneric' }
    }
  }, [])

  return { load, save }
}
