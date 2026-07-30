'use client'

import { useMemo } from 'react'
import { useTranslations } from 'next-intl'
import { Plus } from 'lucide-react'
import { useAgentFleet } from '../hooks/useAgentFleet'
import { AgentCard } from './AgentCard'
import { AgentDetailModal } from './AgentDetailModal'
import { NewAgentForm } from './NewAgentForm'
import { CatalogToolbar } from '@/features/deck/components/library/CatalogToolbar'
import { EmptyCatalog } from '@/features/deck/components/library/EmptyCatalog'
import { useCapabilitiesParams } from '@/features/capabilities/hooks/useCapabilitiesParams'

export function AgentsTab() {
  const t = useTranslations('settings.agents')
  const tLib = useTranslations('deck.library')
  const { loading, agents, capabilities, models, efforts, updateAgent, createAgent, disableAgent } = useAgentFleet()
  const { params, setParams } = useCapabilitiesParams('agents')

  const q = params.get('q') ?? ''
  const status = params.get('status')
  const role = params.get('role')
  const modelFilter = params.get('model')
  const sort = params.get('sort') ?? 'name'
  const item = params.get('item')
  const isCreating = params.get('action') === 'new'

  const modelOptions = useMemo(() => models.map((m) => ({ id: m.value, label: m.displayName })), [models])

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const list = agents.filter((a) => {
      if (status === 'active' && !a.isActive) return false
      if (status === 'disabled' && a.isActive) return false
      if (role && !a.visibleToRoles.includes(role)) return false
      if (modelFilter && a.model !== modelFilter) return false
      if (!needle) return true
      return `${a.name} ${a.id} ${a.description ?? ''} ${a.persona ?? ''} ${a.model}`.toLowerCase().includes(needle)
    })

    if (sort === 'model') list.sort((a, b) => a.model.localeCompare(b.model))
    else if (sort === 'status') list.sort((a, b) => Number(b.isActive) - Number(a.isActive))
    else list.sort((a, b) => a.name.localeCompare(b.name))
    return list
  }, [agents, q, status, role, modelFilter, sort])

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

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <p className="text-xs text-muted">{t('subtitle')}</p>
        <button
          type="button"
          onClick={() => setParams({ action: 'new' })}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors shadow-sm shrink-0"
        >
          <Plus size={14} />
          {t('newAgent')}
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
        />
      )}

      {isCreating && (
        <NewAgentForm
          capabilities={capabilities}
          models={models}
          efforts={efforts}
          onCreate={createAgent}
          onDone={() => setParams({ action: null })}
        />
      )}
    </div>
  )
}
