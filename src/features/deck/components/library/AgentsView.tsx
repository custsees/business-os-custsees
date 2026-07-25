'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { Bot, Crown, GitBranch, Settings2, Zap } from 'lucide-react'
import { Modal } from '@/shared/components/Modal'
import { useDeckParams } from '../../hooks/useDeckParams'
import { relativeTime } from '../../lib/format'
import type { DeckAgentInfo, DeckOverview } from '../../types'
import { CatalogToolbar } from './CatalogToolbar'
import { EmptyCatalog } from './EmptyCatalog'

const BUSINESS_TOOL_PREFIX = 'mcp__business-os__'

function AgentCard({ agent, onOpen, delay }: { agent: DeckAgentInfo; onOpen: () => void; delay: number }) {
  const t = useTranslations('deck.library')
  const locale = useLocale()
  const ago = relativeTime(agent.lastActiveAt, locale)
  return (
    <button
      type="button"
      onClick={onOpen}
      className="deck-card deck-fade-in flex flex-col gap-2 p-4 text-left"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-center gap-2">
        <Bot className="size-4 shrink-0 text-primary" aria-hidden="true" />
        <span className="truncate text-sm font-semibold">{agent.name}</span>
        {agent.isDefault && (
          <span className="deck-chip deck-chip-demo">
            <Crown className="size-3" aria-hidden="true" />
            {t('defaultAgent')}
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-1 text-[11px] text-muted">
        <span className="deck-chip">{agent.model}</span>
        <span className="deck-chip">{agent.effort}</span>
        <span className="deck-chip">{t('toolCount', { count: agent.tools.length })}</span>
      </div>
      {agent.skills.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 text-[11px]">
          <Zap className="size-3 text-primary" aria-hidden="true" />
          {agent.skills.map((s) => (
            <span key={s} className="deck-chip">{s}</span>
          ))}
        </div>
      )}
      {agent.canDelegateTo.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 text-[11px] text-muted">
          <GitBranch className="size-3" aria-hidden="true" />
          <span className="truncate">{t('delegatesTo', { agents: agent.canDelegateTo.join(', ') })}</span>
        </div>
      )}
      <div className="mt-auto flex items-center gap-2 text-[11px] text-muted">
        <span>{t('sessionCount', { count: agent.sessions })}</span>
        {ago && <span className="ml-auto">{t('lastActive', { ago })}</span>}
      </div>
    </button>
  )
}

function AgentDetailModal({ agent, all, onClose }: { agent: DeckAgentInfo; all: DeckAgentInfo[]; onClose: () => void }) {
  const t = useTranslations('deck.library')
  const locale = useLocale()
  const delegatedFrom = all.filter((a) => a.canDelegateTo.includes(agent.id)).map((a) => a.id)
  const businessTools = agent.tools.filter((x) => x.startsWith(BUSINESS_TOOL_PREFIX)).map((x) => x.slice(BUSINESS_TOOL_PREFIX.length))
  const builtinTools = agent.tools.filter((x) => !x.startsWith(BUSINESS_TOOL_PREFIX))
  const ago = relativeTime(agent.lastActiveAt, locale)
  return (
    <Modal
      open
      onClose={onClose}
      title={agent.name}
      footer={
        <Link href="/settings" className="deck-chip-btn deck-chip-btn-active inline-flex" onClick={onClose}>
          <Settings2 className="size-3.5" aria-hidden="true" />
          {t('manageInSettings')}
        </Link>
      }
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="deck-chip">{agent.id}</span>
        <span className="deck-chip">{agent.model}</span>
        <span className="deck-chip">{agent.effort}</span>
        {agent.isDefault && <span className="deck-chip deck-chip-demo">{t('defaultAgent')}</span>}
        <span className="ml-auto text-[11px] text-muted">
          {t('sessionCount', { count: agent.sessions })}
          {ago ? ` · ${ago}` : ''}
        </span>
      </div>
      {agent.description && <p className="text-xs text-muted">{agent.description}</p>}
      {agent.personaExcerpt && (
        <div>
          <h3 className="deck-card-title mb-1">{t('personaExcerpt')}</h3>
          <p className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border-subtle bg-card-hover/50 p-3 text-xs text-foreground/80">
            {agent.personaExcerpt}
            {agent.personaExcerpt.length >= 400 ? '…' : ''}
          </p>
        </div>
      )}
      <div>
        <h3 className="deck-card-title mb-1">{t('skillsEquipped')}</h3>
        <div className="flex flex-wrap gap-1">
          {agent.skills.length === 0 && <span className="text-xs text-muted">{t('noSkills')}</span>}
          {agent.skills.map((s) => (
            <span key={s} className="deck-chip">{s}</span>
          ))}
        </div>
      </div>
      <div>
        <h3 className="deck-card-title mb-1">{t('businessTools', { count: businessTools.length })}</h3>
        <div className="flex flex-wrap gap-1">
          {businessTools.map((x) => (
            <span key={x} className="deck-chip">{x}</span>
          ))}
        </div>
      </div>
      {builtinTools.length > 0 && (
        <div>
          <h3 className="deck-card-title mb-1">{t('builtinTools', { count: builtinTools.length })}</h3>
          <div className="flex flex-wrap gap-1">
            {builtinTools.map((x) => (
              <span key={x} className="deck-chip">{x}</span>
            ))}
          </div>
        </div>
      )}
      {(agent.canDelegateTo.length > 0 || delegatedFrom.length > 0) && (
        <div>
          <h3 className="deck-card-title mb-1">{t('delegation')}</h3>
          <div className="space-y-1 text-xs text-muted">
            {agent.canDelegateTo.length > 0 && <p>{t('delegatesTo', { agents: agent.canDelegateTo.join(', ') })}</p>}
            {delegatedFrom.length > 0 && <p>{t('delegatedFrom', { agents: delegatedFrom.join(', ') })}</p>}
          </div>
        </div>
      )}
    </Modal>
  )
}

export function AgentsView({ overview }: { overview: DeckOverview }) {
  const t = useTranslations('deck.library')
  const { params, setParams } = useDeckParams()
  const agents = useMemo(() => overview.inventory?.agents ?? [], [overview])

  const q = params.get('q') ?? ''
  const sort = params.get('sort') ?? 'sessions'
  const item = params.get('item')

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const list = agents.filter((a) => {
      if (!needle) return true
      return `${a.id} ${a.name} ${a.description ?? ''} ${a.skills.join(' ')}`.toLowerCase().includes(needle)
    })
    if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name))
    else list.sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name))
    return list
  }, [agents, q, sort])

  const open = item ? agents.find((a) => a.id === item) : undefined

  if (agents.length === 0) return <EmptyCatalog message={t('noAgentsConfigured')} />

  return (
    <div>
      <CatalogToolbar
        search={q}
        onSearch={(v) => setParams({ q: v })}
        count={filtered.length}
        groups={[]}
        sort={{
          options: [
            { id: 'sessions', label: t('sortSessions') },
            { id: 'name', label: t('sortName') },
          ],
          value: sort,
          onChange: (v) => setParams({ sort: v }),
        }}
      />
      {filtered.length === 0 ? (
        <EmptyCatalog message={t('noResults')} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((agent, i) => (
            <AgentCard key={agent.id} agent={agent} delay={i * 40} onOpen={() => setParams({ item: agent.id })} />
          ))}
        </div>
      )}
      {open && <AgentDetailModal agent={open} all={agents} onClose={() => setParams({ item: null })} />}
    </div>
  )
}
