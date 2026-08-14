'use client'

import { DaptaCard } from './DaptaCard'

/**
 * Direct-connection MCP providers (single workspace key, no OAuth) — the
 * MCP sub-tab's right pane. Only Dapta exists today, but the grid wrapper
 * is intentionally provider-agnostic: a second direct-connection provider
 * slots in here without restructuring this component or its tab.
 */
export function McpServersSection() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <DaptaCard />
    </div>
  )
}
