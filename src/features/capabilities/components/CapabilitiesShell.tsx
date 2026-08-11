'use client'

import { useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import {
  Plug, Zap, Bot, Cable, Clock3, KeyRound, Settings2, type LucideIcon,
} from 'lucide-react'
import {
  CAPABILITIES_TABS,
  DEFAULT_CAPABILITIES_TAB,
  PRIMARY_CAPABILITIES_TABS,
  SECONDARY_CAPABILITIES_TABS,
  type CapabilitiesTabId,
} from '../types'
import { IntegrationsTab } from './tabs/IntegrationsTab'
import { SkillsTab } from './tabs/SkillsTab'
import { AgentsTab } from '@/features/agents-admin/components/AgentsTab'
import { CronJobList } from '@/features/cron/components'
import { CredentialsTab } from './tabs/CredentialsTab'
import { McpTab } from './tabs/McpTab'
import { CapabilitiesHarnessJourney } from './CapabilitiesHarnessJourney'

/**
 * `/capabilities` shell (PRP 25): tabs across the top, not a side rail — six
 * short destinations, and the rail is already `/deck`/`/finanzas`'s language
 * for DATA views, not configuration screens.
 *
 * The active tab lives in `?tab=`, same pattern as `FinancesShell`'s period
 * param: a shared link means what it showed, and an unknown tab falls back
 * to the first one instead of rendering a blank pane.
 */

const TAB_ICONS: Record<CapabilitiesTabId, LucideIcon> = {
  integrations: Plug,
  skills: Zap,
  agents: Bot,
  mcp: Cable,
  automations: Clock3,
  credentials: KeyRound,
}

const TAB_SET = new Set<string>(CAPABILITIES_TABS)

export function CapabilitiesShell() {
  const t = useTranslations('capabilities')
  const router = useRouter()
  const searchParams = useSearchParams()

  const rawTab = searchParams.get('tab') ?? DEFAULT_CAPABILITIES_TAB
  const tab: CapabilitiesTabId = TAB_SET.has(rawTab) ? (rawTab as CapabilitiesTabId) : DEFAULT_CAPABILITIES_TAB

  const navigate = useCallback(
    (next: CapabilitiesTabId) => {
      router.replace(next === DEFAULT_CAPABILITIES_TAB ? '/capabilities' : `/capabilities?tab=${next}`, { scroll: false })
    },
    [router],
  )

  const renderTab = (id: CapabilitiesTabId, groupClassName = '') => {
    const Icon = TAB_ICONS[id]
    const isActive = tab === id
    return (
      <button
        key={id}
        type="button"
        onClick={() => navigate(id)}
        className={`nav-item capabilities-harness-tab w-auto shrink-0 whitespace-nowrap text-sm md:text-xs ${groupClassName} ${isActive ? 'nav-item-active' : ''}`}
        aria-current={isActive ? 'page' : undefined}
      >
        <Icon className="size-5 md:size-[15px]" />
        {t(`tabs.${id}`)}
      </button>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle px-4 py-3 md:px-6">
        <div className="min-w-0">
          <h1 className="text-xl md:text-2xl font-bold tracking-tight flex items-center gap-2.5">
            <Settings2 size={22} className="text-primary" /> {t('title')}
          </h1>
          <p className="text-[11px] text-muted mt-1">{t('subtitle')}</p>
        </div>
      </header>

      <nav aria-label={t('harness.navLabel')} className="capabilities-harness-nav shrink-0 border-b border-border-subtle px-3 py-2 md:px-6">
        <div className="capabilities-harness-primary" role="group" aria-label={t('harness.primaryLabel')}>
          <p className="sr-only">{t('harness.primaryLabel')}</p>
          <div className="capabilities-harness-primary-tabs">
            {PRIMARY_CAPABILITIES_TABS.map((id) =>
              renderTab(id, 'capabilities-harness-primary-tab'),
            )}
          </div>
          <CapabilitiesHarnessJourney activeTab={tab} />
        </div>

        <div className="capabilities-harness-secondary" role="group" aria-label={t('harness.secondaryLabel')}>
          <p className="capabilities-harness-group-label">{t('harness.secondaryLabel')}</p>
          <div className="flex flex-wrap gap-1">
            {SECONDARY_CAPABILITIES_TABS.map((id) => renderTab(id, 'capabilities-harness-secondary-tab'))}
          </div>
        </div>
      </nav>

      <main className="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">
        {tab === 'integrations' && <IntegrationsTab />}
        {tab === 'skills' && <SkillsTab />}
        {tab === 'agents' && <AgentsTab />}
        {tab === 'mcp' && <McpTab />}
        {tab === 'automations' && <CronJobList />}
        {tab === 'credentials' && <CredentialsTab />}
      </main>
    </div>
  )
}
