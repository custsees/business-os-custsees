'use client'

import { useTranslations } from 'next-intl'
import { useAgentFleet } from '@/features/agents-admin/hooks/useAgentFleet'
import { AppCatalogGrid } from '@/features/mcp-connections'

/**
 * MCP tab (PRP 25 → mcp-app-connections epic PRP 02). Two things share this
 * tab: the internal `business-os` server (always on, dynamic tool count —
 * unchanged from the original placeholder) and the app catalog (Gmail,
 * Slack, Notion, ... via Composio) this PRP replaces the placeholder with.
 *
 * Grid is real but inert here: every app shows its true state, nothing is
 * connectable yet — PRP 03 adds `+ Connect`.
 */
export function McpTab() {
  const t = useTranslations('capabilities.mcp')
  const { capabilities } = useAgentFleet()
  const staticCount = capabilities.tools.length > 0 ? capabilities.tools.length : 25
  const count = staticCount + (capabilities.actions?.filter((action) => action.active).length ?? 0)

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted text-center">
        {t('internalNote', { name: 'business-os', count })}
      </p>
      <p className="text-xs text-muted text-center">{t('connectedActionNote')}</p>
      <AppCatalogGrid />
    </div>
  )
}
