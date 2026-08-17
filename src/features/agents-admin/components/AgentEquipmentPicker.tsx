'use client'

import { useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import { ChevronDown, ChevronRight, Search } from 'lucide-react'
import type { SafeAgentEquipmentConnection, ToolPolicy } from '@/lib/mcp-connections/types'
import {
  isBlueprintRecommended,
  setConnectionFullGrant,
  toggleConnectionGranted,
  toggleTool,
  type AgentEquipmentSelectionMap,
} from '../lib/agent-equipment-selection'

const POLICY_LABEL_KEY: Record<ToolPolicy, string> = {
  safe_read: 'policySafeRead',
  sensitive_read: 'policySensitiveRead',
  preview: 'policyPreview',
  commit: 'policyCommit',
  direct_effect: 'policyDirectEffect',
  // Unreachable in practice — activate_mcp_connection never persists a
  // restricted tool into allowed_tools, so it can never appear in
  // workspaceTools. Kept for type exhaustiveness, not because the UI can
  // render it.
  restricted: 'policyRestricted',
}

interface AgentEquipmentPickerProps {
  /** Every active connection this agent could hold — `getAgentEquipment`'s result for an existing agent, or `getEquipmentCatalog`'s result (always `isGranted: false`) for a not-yet-created one. */
  connections: SafeAgentEquipmentConnection[]
  selection: AgentEquipmentSelectionMap
  onChange: (next: AgentEquipmentSelectionMap) => void
  /** Decision 5's pre-fill badge — the hire/review screen's blueprint id, or null for the plain create form. */
  blueprintId?: string | null
}

/**
 * agent-mcp-equipment PRP 03 — the shared equipment picker for both the
 * create form and the hire/review screen. A flat, searchable tool list is
 * the primary interaction (decision 4: Composio's ~100 apps have no pack
 * concept, only Dapta does), not a pack-shaped UI that would render empty
 * for almost the whole catalog.
 */
export function AgentEquipmentPicker({ connections, selection, onChange, blueprintId = null }: AgentEquipmentPickerProps) {
  const t = useTranslations('settings.agents.equipment')
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [toolQueries, setToolQueries] = useState<Record<string, string>>({})

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return connections.filter((c) => !needle || `${c.displayName} ${c.provider}`.toLowerCase().includes(needle))
  }, [connections, query])

  const selectedCount = Object.keys(selection).length
  const daptaWorkspaceTools = connections.find((c) => c.slug === 'dapta')?.workspaceTools

  function toggleExpanded(slug: string) {
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(slug)) next.delete(slug)
      else next.add(slug)
      return next
    })
  }

  return (
    <div className="space-y-2 border border-border-subtle rounded-lg p-2 bg-card/30">
      <div className="flex items-center justify-between gap-2">
        <div className="relative flex-1">
          <Search size={12} className="absolute left-2.5 top-2 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('searchConnections')}
            aria-label={t('searchConnections')}
            className="w-full text-[11px] pl-7 pr-2.5 py-1 bg-card/80 border border-border-subtle rounded-md text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
          />
        </div>
        <span className="text-[10px] text-muted shrink-0">{t('selectedCount', { count: selectedCount })}</span>
      </div>

      <div className="max-h-64 overflow-y-auto space-y-1 pr-1">
        {visible.length === 0 && <p className="text-[11px] text-muted px-1 py-2">{t('noConnectionsMatch')}</p>}
        {visible.map((conn) => {
          const isChecked = conn.slug in selection
          const grant = selection[conn.slug]
          const isFullGrant = isChecked && grant === null
          const isOpen = expanded.has(conn.slug)
          const recommended = isBlueprintRecommended(selection, blueprintId, conn.slug, daptaWorkspaceTools)
          const toolQuery = (toolQueries[conn.slug] ?? '').trim().toLowerCase()
          const toolList = conn.workspaceTools.filter((tool) => !toolQuery || tool.toLowerCase().includes(toolQuery))
          const inertList = conn.inertTools.filter((tool) => !toolQuery || tool.toLowerCase().includes(toolQuery))

          return (
            <div key={conn.slug} className="rounded-md border border-border-subtle/60">
              <div className="flex items-center gap-1.5 px-2 py-1.5">
                <button
                  type="button"
                  onClick={() => toggleExpanded(conn.slug)}
                  className="text-muted hover:text-foreground/80 shrink-0"
                  aria-label={isOpen ? t('collapse') : t('expand')}
                  aria-expanded={isOpen}
                >
                  {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                </button>
                <label className="flex flex-1 min-w-0 items-center gap-1.5 text-[11px] text-foreground/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={(e) => onChange(toggleConnectionGranted(selection, conn.slug, e.target.checked))}
                  />
                  <span className="truncate">{conn.displayName}</span>
                  <span className="text-[9.5px] text-muted shrink-0">({conn.provider})</span>
                </label>
                {recommended && <span className="deck-chip shrink-0" style={{ color: 'var(--primary)' }}>{t('recommended')}</span>}
                {isChecked && (
                  <span className="text-[9.5px] text-muted shrink-0">
                    {isFullGrant ? t('allTools') : t('toolCount', { count: grant?.length ?? 0 })}
                  </span>
                )}
              </div>

              {isChecked && isOpen && (
                <div className="border-t border-border-subtle/50 px-2 py-1.5 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onChange(setConnectionFullGrant(selection, conn.slug))}
                      disabled={isFullGrant}
                      className={`px-2 py-0.5 rounded text-[10px] font-medium shrink-0 transition-colors ${
                        isFullGrant ? 'bg-primary/15 text-primary' : 'text-muted hover:text-foreground/80'
                      }`}
                    >
                      {t('grantAllTools')}
                    </button>
                    <input
                      type="search"
                      value={toolQueries[conn.slug] ?? ''}
                      onChange={(e) => setToolQueries((current) => ({ ...current, [conn.slug]: e.target.value }))}
                      placeholder={t('searchTools')}
                      aria-label={t('searchTools')}
                      className="flex-1 text-[10.5px] px-2 py-0.5 bg-card/80 border border-border-subtle rounded text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
                    />
                  </div>
                  {toolList.length === 0 && inertList.length === 0 && (
                    <p className="text-[10.5px] text-muted">{t('noToolsMatch')}</p>
                  )}
                  <div className="max-h-32 overflow-y-auto grid grid-cols-2 gap-1">
                    {toolList.map((tool) => {
                      const checked = isFullGrant || (grant?.includes(tool) ?? false)
                      const policy = conn.toolPolicyMap[tool]
                      return (
                        <label key={tool} className="flex items-center gap-1.5 text-[10.5px] text-foreground/75 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => onChange(toggleTool(selection, conn.slug, conn.workspaceTools, tool))}
                          />
                          <span className="truncate">{tool}</span>
                          {policy && <span className="text-[9px] text-muted shrink-0">{t(POLICY_LABEL_KEY[policy])}</span>}
                        </label>
                      )
                    })}
                    {inertList.map((tool) => (
                      <span key={tool} className="flex items-center gap-1.5 text-[10.5px] text-muted/60" title={t('inertToolHint')}>
                        <span className="truncate line-through decoration-muted/40">{tool}</span>
                        <span className="text-[9px] shrink-0">{t('notEnabled')}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
