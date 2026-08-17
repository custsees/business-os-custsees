'use client'

import { useMemo } from 'react'
import { useTranslations } from 'next-intl'
import { Plus, RefreshCw } from 'lucide-react'
import { useAgentFleet } from '../hooks/useAgentFleet'
import { AgentCard } from './AgentCard'
import { AgentDetailModal } from './AgentDetailModal'
import { AgentReviewScreen } from './AgentReviewScreen'
import { NewAgentForm } from './NewAgentForm'
import { CatalogToolbar } from '@/features/deck/components/library/CatalogToolbar'
import { EmptyCatalog } from '@/features/deck/components/library/EmptyCatalog'
import { useCapabilitiesParams } from '@/features/capabilities/hooks/useCapabilitiesParams'

export function AgentsTab() {
  const t = useTranslations('settings.agents')
  const tLib = useTranslations('deck.library')
  const {
    loading, agents, capabilities, models, efforts, discovery, refreshingModels, refreshModels,
    updateAgent, createAgent, disableAgent, activateAgent, discardDraft,
    fetchEquipmentCatalog, fetchAgentEquipment, saveAgentEquipment,
  } = useAgentFleet()
  const { params, setParams } = useCapabilitiesParams('agents')

  const q = params.get('q') ?? ''
  const status = params.get('status')
  const role = params.get('role')
  const modelFilter = params.get('model')
  const categoryFilter = params.get('cat')
  const sort = params.get('sort') ?? 'name'
  const item = params.get('item')
  const isCreating = params.get('action') === 'new'
  // Set by the hire flow's navigation (PRP 03) after POST /api/settings/agents/hire.
  // Only honored while the target agent is still a draft (isActive: false) —
  // a stale/reused URL after activation just falls through to the normal
  // detail modal instead of re-showing a review screen for a live agent.
  const isReviewing = params.get('review') === '1'

  const modelOptions = useMemo(() => models.map((m) => ({ id: m.value, label: m.displayName })), [models])
  const categoryOptions = useMemo(() => {
    const cats = Array.from(new Set(agents.map((a) => a.category).filter((c): c is string => Boolean(c))))
    return cats.map((c) => ({ id: c, label: c }))
  }, [agents])
  // Primer modelo NO-legacy del catálogo — el que se sugiere para agentes que
  // todavía usan uno anterior. Nunca se aplica solo (PRP 26 §6): solo un chip.
  const recommendedModel = useMemo(() => models.find((m) => !m.legacy), [models])

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const list = agents.filter((a) => {
      if (status === 'active' && !a.isActive) return false
      if (status === 'disabled' && a.isActive) return false
      if (role && !a.visibleToRoles.includes(role)) return false
      if (modelFilter && a.model !== modelFilter) return false
      if (categoryFilter && a.category !== categoryFilter) return false
      if (!needle) return true
      return `${a.name} ${a.id} ${a.description ?? ''} ${a.persona ?? ''} ${a.category ?? ''} ${a.model}`.toLowerCase().includes(needle)
    })

    if (sort === 'model') list.sort((a, b) => a.model.localeCompare(b.model))
    else if (sort === 'status') list.sort((a, b) => Number(b.isActive) - Number(a.isActive))
    else list.sort((a, b) => a.name.localeCompare(b.name))
    return list
  }, [agents, q, status, role, modelFilter, categoryFilter, sort])

  const openAgent = item ? agents.find((a) => a.id === item || a.name === item) : undefined

  if (loading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="deck-card deck-skeleton h-[150px]" />
        ))}
      </div>
    )
  }

  if (isReviewing && openAgent && !openAgent.isActive) {
    return (
      <AgentReviewScreen
        agent={openAgent}
        capabilities={capabilities}
        models={models}
        efforts={efforts}
        onUpdate={updateAgent}
        onActivate={activateAgent}
        onDiscard={discardDraft}
        onFetchEquipment={fetchAgentEquipment}
        onSaveEquipment={saveAgentEquipment}
        onDone={() => setParams({ item: null, review: null })}
      />
    )
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-1.5">
        <p className="text-xs text-muted">{t('subtitle')}</p>
        <button
          type="button"
          data-tour="agents.new-agent"
          onClick={() => setParams({ action: 'new' })}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors shadow-sm shrink-0"
        >
          <Plus size={14} />
          {t('newAgent')}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-3 text-[11px] text-muted">
        <span>
          {!discovery.ran
            ? t('discoveryUnavailable')
            : discovery.error
              ? t('discoveryFailed')
              : t('catalogSummary', { count: models.length, newCount: discovery.newCount })}
        </span>
        <button
          type="button"
          onClick={refreshModels}
          disabled={refreshingModels}
          className="flex items-center gap-1 text-primary hover:text-primary/80 transition-colors disabled:opacity-50"
        >
          <RefreshCw size={11} className={refreshingModels ? 'animate-spin' : ''} />
          {t('refreshModels')}
        </button>
      </div>

      {agents.length === 0 ? (
        <EmptyCatalog message={t('none')} />
      ) : (
        <>
          <CatalogToolbar
            search={q}
            onSearch={(v) => setParams({ q: v })}
            count={filtered.length}
            groups={[
              {
                id: 'status',
                options: [
                  { id: 'active', label: 'Activos' },
                  { id: 'disabled', label: 'Deshabilitados' },
                ],
                value: status,
                onChange: (v) => setParams({ status: v }),
              },
              {
                id: 'role',
                options: [
                  { id: 'owner', label: t('roleOwner') },
                  { id: 'admin', label: t('roleAdmin') },
                  { id: 'member', label: t('roleMember') },
                ],
                value: role,
                onChange: (v) => setParams({ role: v }),
              },
              ...(categoryOptions.length > 0
                ? [
                    {
                      id: 'cat',
                      options: categoryOptions,
                      value: categoryFilter,
                      onChange: (v: string | null) => setParams({ cat: v }),
                    },
                  ]
                : []),
              ...(modelOptions.length > 0
                ? [
                    {
                      id: 'model',
                      options: modelOptions,
                      value: modelFilter,
                      onChange: (v: string | null) => setParams({ model: v }),
                    },
                  ]
                : []),
            ]}
            sort={{
              options: [
                { id: 'name', label: tLib('sortName') },
                { id: 'model', label: 'Modelo' },
                { id: 'status', label: 'Estado' },
              ],
              value: sort,
              onChange: (v) => setParams({ sort: v }),
            }}
          />

          {filtered.length === 0 ? (
            <EmptyCatalog message={tLib('noResults')} />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((agent, i) => (
                <AgentCard
                  key={agent.id}
                  agent={agent}
                  delay={i * 40}
                  onOpen={() => setParams({ item: agent.id })}
                  recommendedModelName={
                    recommendedModel && agent.model !== recommendedModel.value ? recommendedModel.displayName : undefined
                  }
                />
              ))}
            </div>
          )}
        </>
      )}

      {openAgent && (
        <AgentDetailModal
          agent={openAgent}
          capabilities={capabilities}
          models={models}
          efforts={efforts}
          onClose={() => setParams({ item: null })}
          onUpdate={updateAgent}
          onDisable={disableAgent}
          onDelete={discardDraft}
          onFetchEquipment={fetchAgentEquipment}
          onSaveEquipment={saveAgentEquipment}
        />
      )}

      {isCreating && (
        <NewAgentForm
          capabilities={capabilities}
          models={models}
          efforts={efforts}
          onCreate={createAgent}
          onFetchEquipmentCatalog={fetchEquipmentCatalog}
          onSaveEquipment={saveAgentEquipment}
          onDone={() => setParams({ action: null })}
        />
      )}
    </div>
  )
}
