'use client'

import { useTranslations } from 'next-intl'
import { ComingSoon } from '@/shared/components/ComingSoon'
import { useAgentFleet } from '@/features/agents-admin/hooks/useAgentFleet'

/**
 * MCP tab (PRP 25 / PRP 05) — an honest placeholder for external servers,
 * but with dynamic tool count for the built-in internal business-os server.
 */
export function McpTab() {
  const t = useTranslations('capabilities.mcp')
  const { capabilities } = useAgentFleet()
  const count = capabilities.tools.length > 0 ? capabilities.tools.length : 25

  return (
    <div className="space-y-4">
      <ComingSoon title={t('title')} body={t('body')} />
      <p className="text-xs text-muted text-center">
        {t('internalNote', { name: 'business-os', count })}
      </p>
    </div>
  )
}
