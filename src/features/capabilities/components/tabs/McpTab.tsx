'use client'

import { useTranslations } from 'next-intl'
import { ComingSoon } from '@/shared/components/ComingSoon'

/**
 * MCP tab (PRP 25) — an honest placeholder, not a feature. Connecting
 * external MCP servers isn't built here; the note below exists so the
 * placeholder doesn't read as "this installation has no MCP at all", which
 * would be a lie by omission — the daemon already runs one, internally.
 */
export function McpTab() {
  const t = useTranslations('capabilities.mcp')
  return (
    <div className="space-y-4">
      <ComingSoon title={t('title')} body={t('body')} />
      <p className="text-xs text-muted text-center">
        {/* Count from daemon/src/agent/tools/index.ts's BUSINESS_OS_TOOL_IDS —
            update if that list changes. Not fetched live: this is a static
            placeholder note, not a claim worth a round trip. */}
        {t('internalNote', { name: 'business-os', count: 25 })}
      </p>
    </div>
  )
}
