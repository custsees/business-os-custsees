'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Search, Loader2, Bot, Wrench, Clock, X, Wand2, Link2, Zap, Cable } from 'lucide-react'
import type { DeckOverview, DeckInventory } from '@/features/deck/types'
import type { Job } from '../../data'
import { suggestLinks } from '../../lib/suggest-links'
import type { AutonomyLinkedKind } from '../../hooks/useAutonomyState'

interface LinkPickerProps {
  job: Job
  currentRef: string | null
  onSelect: (kind: AutonomyLinkedKind, ref: string, label: string) => void
  onUnlink: () => void
  onCancel: () => void
  overview: DeckOverview | null
  loading: boolean
}

export function LinkPicker({ job, currentRef, onSelect, onUnlink, onCancel, overview, loading }: LinkPickerProps) {
  const t = useTranslations('autonomy.link')
  const [filter, setFilter] = useState('')
  // 'tool' (an MCP tool) / 'api' (an API route) have no fleet inventory to
  // browse — DeckInventory only enumerates skills/agents/crons — so unlike
  // those three, this is manual entry, not a picked-from-a-list match
  // (agent-blueprint-taxonomy PRP 04).
  const [manualKind, setManualKind] = useState<'tool' | 'api'>('tool')
  const [manualRef, setManualRef] = useState('')
  const [manualLabel, setManualLabel] = useState('')

  if (loading) {
    return (
      <div className="rounded-lg border border-border-subtle bg-background p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-muted uppercase tracking-wider">{t('pickerTitle')}</span>
          <button type="button" onClick={onCancel} className="text-muted hover:text-foreground"><X size={14} /></button>
        </div>
        <div className="text-center text-muted flex items-center justify-center gap-2 text-xs py-4">
          <Loader2 className="animate-spin" size={14} /> {t('loading')}
        </div>
      </div>
    )
  }

  // Deck inventory is a convenience for picking known fleet artifacts. An
  // outage must never remove the manual Tool/API evidence path, and the app
  // can still supply a safe Action-only fallback while the daemon is down.
  const inventory = overview?.inventory ?? null
  const suggestions = inventory ? suggestLinks(job, inventory) : []

  const matchFilter = (str: string) => str.toLowerCase().includes(filter.toLowerCase())
  const filteredSkills = (inventory?.skills ?? []).filter(s => matchFilter(s.name) || matchFilter(s.description || ''))
  const filteredAgents = (inventory?.agents ?? []).filter(a => matchFilter(a.name) || matchFilter(a.description || ''))
  const filteredCrons = (inventory?.crons ?? []).filter(c => matchFilter(c.label || c.id) || matchFilter(c.prompt))
  const filteredActions = (inventory?.customActions ?? []).filter(a => matchFilter(a.name) || matchFilter(a.provider) || matchFilter(a.description))
  // Every entry here is already active/allowed/non-restricted by construction
  // — listSafeMcpConnectionsForDeck only lists is_active connections, and a
  // restricted tool never appears in allowed_tools (PRP 04).
  const filteredMcpTools = (inventory?.mcpConnections ?? []).flatMap((connection) =>
    connection.allowedTools
      .filter((tool) => matchFilter(connection.provider) || matchFilter(connection.displayName) || matchFilter(tool.bareName))
      .map((tool) => ({ ...tool, provider: connection.provider, displayName: connection.displayName })))

  const hasAnyFiltered = filteredSkills.length > 0 || filteredAgents.length > 0 || filteredCrons.length > 0 || filteredActions.length > 0 || filteredMcpTools.length > 0

  return (
    <div className="rounded-lg border border-border-subtle bg-background flex flex-col max-h-[360px] overflow-hidden">
      <div className="p-3 border-b border-border-subtle flex items-center gap-2">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-2.5 top-2 text-muted" />
          <input
            type="text"
            placeholder={t('searchPlaceholder')}
            value={filter}
            onChange={e => setFilter(e.target.value)}
            className="w-full bg-card border border-border-subtle rounded-md pl-8 pr-3 py-1.5 text-xs text-foreground focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/50"
          />
        </div>
        <button type="button" onClick={onCancel} className="text-muted hover:text-foreground p-1"><X size={16} /></button>
      </div>
      <div className="flex-1 overflow-y-auto p-2 space-y-4">
        {(!overview || overview.daemonOffline || !inventory) && (
          <p className="text-xs text-muted px-2 py-1">{t('daemonOffline')}</p>
        )}
        {!filter && (
          <div className="space-y-1">
            <h4 className="text-[10px] font-bold text-muted uppercase tracking-wider px-2 py-1">{t('suggested')}</h4>
            {suggestions.length > 0 ? (
              suggestions.map(s => (
                <button
                  key={s.ref}
                  type="button"
                  onClick={() => onSelect(s.kind, s.ref, s.label)}
                  className="w-full text-left px-2 py-2 rounded-md hover:bg-card-hover group flex flex-col gap-1 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    {s.kind === 'agent' ? <Bot size={14} className="text-muted" /> : s.kind === 'cron' ? <Clock size={14} className="text-muted" /> : s.kind === 'tool' ? <Zap size={14} className="text-muted" /> : <Wrench size={14} className="text-muted" />}
                    <span className="text-xs text-foreground font-medium truncate">{s.label}</span>
                  </div>
                  <span className="text-[11px] text-muted/80 pl-6 line-clamp-1">{s.because}</span>
                </button>
              ))
            ) : (
              <p className="text-[11px] text-muted px-2 py-1">{t('noSuggestions')}</p>
            )}
          </div>
        )}
        
        {hasAnyFiltered ? (
          <div className="space-y-4">
            {filteredSkills.length > 0 && (
              <div className="space-y-1">
                <h4 className="text-[10px] font-bold text-muted uppercase tracking-wider px-2 py-1">{t('kind.skill')}</h4>
                {filteredSkills.map(s => (
                  <button key={s.name} type="button" onClick={() => onSelect('skill', s.name, s.name)} className="w-full text-left px-2 py-1.5 rounded-md hover:bg-card-hover flex items-center justify-between gap-2 transition-colors">
                    <span className="text-xs text-foreground font-medium truncate">{s.name}</span>
                    <span className="text-[10px] text-muted whitespace-nowrap">{t('stats.invocations', { count: s.invocations })}</span>
                  </button>
                ))}
              </div>
            )}
            {filteredAgents.length > 0 && (
              <div className="space-y-1">
                <h4 className="text-[10px] font-bold text-muted uppercase tracking-wider px-2 py-1">{t('kind.agent')}</h4>
                {filteredAgents.map(a => (
                  <button key={a.id} type="button" onClick={() => onSelect('agent', a.id, a.name)} className="w-full text-left px-2 py-1.5 rounded-md hover:bg-card-hover flex items-center justify-between gap-2 transition-colors">
                    <span className="text-xs text-foreground font-medium truncate">{a.name}</span>
                    <span className="text-[10px] text-muted whitespace-nowrap">{t('stats.sessions', { count: a.sessions })}</span>
                  </button>
                ))}
              </div>
            )}
            {filteredCrons.length > 0 && (
              <div className="space-y-1">
                <h4 className="text-[10px] font-bold text-muted uppercase tracking-wider px-2 py-1">{t('kind.cron')}</h4>
                {filteredCrons.map(c => (
                  <button key={c.id} type="button" onClick={() => onSelect('cron', c.id, c.label || c.id)} className="w-full text-left px-2 py-1.5 rounded-md hover:bg-card-hover flex items-center justify-between gap-2 transition-colors">
                    <span className="text-xs text-foreground font-medium truncate">{c.label || c.id}</span>
                    <span className="text-[10px] text-muted whitespace-nowrap">{c.lastStatus ? t('stats.lastRunStatus', { status: c.lastStatus }) : t('stats.neverRun')}</span>
                  </button>
                ))}
              </div>
            )}
            {filteredActions.length > 0 && (
              <div className="space-y-1">
                <h4 className="text-[10px] font-bold text-muted uppercase tracking-wider px-2 py-1">{t('kind.action')}</h4>
                {filteredActions.map(action => (
                  <button key={action.id} type="button" disabled={!action.isActive} onClick={() => onSelect('tool', action.id, action.name)} className="w-full text-left px-2 py-1.5 rounded-md hover:bg-card-hover flex items-center justify-between gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                    <span className="text-xs text-foreground font-medium truncate">{action.name}</span>
                    <span className="text-[10px] text-muted whitespace-nowrap">{action.isActive ? action.provider : t('actionInactive')}</span>
                  </button>
                ))}
              </div>
            )}
            {filteredMcpTools.length > 0 && (
              <div className="space-y-1">
                <h4 className="text-[10px] font-bold text-muted uppercase tracking-wider px-2 py-1">{t('kind.mcpTool')}</h4>
                {filteredMcpTools.map(tool => (
                  <button key={tool.qualifiedName} type="button" onClick={() => onSelect('tool', tool.qualifiedName, tool.bareName)} className="w-full text-left px-2 py-1.5 rounded-md hover:bg-card-hover flex items-center justify-between gap-2 transition-colors">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <Cable size={12} className="text-muted shrink-0" />
                      <span className="text-xs text-foreground font-medium truncate">{tool.bareName}</span>
                    </span>
                    <span className="text-[10px] text-muted whitespace-nowrap">{tool.displayName} · {t('stats.invocations', { count: tool.invocations })}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : filter && (
          <p className="text-[11px] text-muted px-2 py-1">{t('noResults')}</p>
        )}

        <div className="space-y-1.5 pt-2 border-t border-border-subtle/60">
          <h4 className="text-[10px] font-bold text-muted uppercase tracking-wider px-2 py-1 flex items-center gap-1.5">
            <Wand2 size={11} /> {t('manual.title')}
          </h4>
          <div className="px-2 flex flex-col gap-1.5">
            <select
              value={manualKind}
              onChange={(e) => setManualKind(e.target.value as 'tool' | 'api')}
              className="bg-card border border-border-subtle rounded-md px-2 py-1.5 text-xs text-foreground focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/50"
            >
              <option value="tool">{t('kind.tool')}</option>
              <option value="api">{t('kind.api')}</option>
            </select>
            <input
              type="text"
              placeholder={t('manual.refPlaceholder')}
              value={manualRef}
              onChange={(e) => setManualRef(e.target.value)}
              className="bg-card border border-border-subtle rounded-md px-2 py-1.5 text-xs text-foreground focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/50"
            />
            <input
              type="text"
              placeholder={t('manual.labelPlaceholder')}
              value={manualLabel}
              onChange={(e) => setManualLabel(e.target.value)}
              className="bg-card border border-border-subtle rounded-md px-2 py-1.5 text-xs text-foreground focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/50"
            />
            <button
              type="button"
              disabled={!manualRef.trim() || !manualLabel.trim()}
              onClick={() => onSelect(manualKind, manualRef.trim(), manualLabel.trim())}
              className="flex items-center justify-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-md bg-primary/15 text-primary transition-colors hover:bg-primary/25 disabled:opacity-40 disabled:pointer-events-none"
            >
              <Link2 size={12} /> {t('manual.submit')}
            </button>
          </div>
        </div>
      </div>
      {currentRef && (
        <div className="p-3 border-t border-border-subtle bg-card-hover/30">
          <button type="button" onClick={onUnlink} className="w-full text-xs font-medium px-3 py-1.5 rounded-md bg-background text-foreground border border-border-subtle transition-colors hover:bg-card-hover">
            {t('unlink')}
          </button>
        </div>
      )}
    </div>
  )
}
