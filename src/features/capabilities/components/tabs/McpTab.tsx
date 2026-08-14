'use client'

import { useTranslations } from 'next-intl'
import { useAgentFleet } from '@/features/agents-admin/hooks/useAgentFleet'
import { AppCatalogGrid, McpServersSection } from '@/features/mcp-connections'
import { useCapabilitiesParams } from '@/features/capabilities/hooks/useCapabilitiesParams'

type McpView = 'catalog' | 'servers'
const MCP_VIEWS: readonly McpView[] = ['catalog', 'servers']

/**
 * MCP tab (PRP 25 → mcp-app-connections epic PRP 02). Three things share
 * this tab: the internal `business-os` server (always on, dynamic tool
 * count), and two sub-tabs — "App Catalog" (Composio's ~100-app catalog,
 * `AppCatalogGrid`) and "MCP Servers" (direct-connection providers like
 * Dapta, `McpServersSection`). Catalog is the default/left sub-tab per
 * direct product decision: it's the far bigger, more-used surface.
 *
 * Sub-tab state lives in `?mcpview=`, same URL-driven pattern as the
 * catalog's own `?mq=`/`?mcat=`/`?mconn=`/`?mpage=` filters.
 */
export function McpTab() {
  const t = useTranslations('capabilities.mcp')
  const { capabilities } = useAgentFleet()
  const { params, setParams } = useCapabilitiesParams('mcp')
  const staticCount = capabilities.tools.length > 0 ? capabilities.tools.length : 25
  const count = staticCount + (capabilities.actions?.filter((action) => action.active).length ?? 0)

  const rawView = params.get('mcpview')
  const view: McpView = MCP_VIEWS.includes(rawView as McpView) ? (rawView as McpView) : 'catalog'

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted text-center">
        {t('internalNote', { name: 'business-os', count })}
      </p>
      <p className="text-xs text-muted text-center">{t('connectedActionNote')}</p>

      <div className="flex justify-center">
        <div className="inline-flex gap-1 rounded-lg border border-border-subtle bg-card-hover p-1" role="tablist" aria-label={t('viewSwitcherLabel')}>
          {MCP_VIEWS.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id}
              onClick={() => setParams({ mcpview: id === 'catalog' ? null : id })}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                view === id ? 'bg-card-active text-foreground border border-border-accent' : 'text-muted hover:text-foreground'
              }`}
            >
              {t(id === 'catalog' ? 'viewCatalog' : 'viewServers')}
            </button>
          ))}
        </div>
      </div>

      {view === 'catalog' ? <AppCatalogGrid /> : <McpServersSection />}
    </div>
  )
}
