'use client'
import { Check } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { AgentAvatar } from '@/shared/components/AgentAvatar'
import { useAgents } from '../hooks/useAgents'

interface AgentPanelProps {
  currentAgentId: string | null
  onSelect: (agentId: string) => void
}

/**
 * Two-tier sidebar's top section (PRP 22): the fleet of agents the current
 * role may talk to, pinned above the conversations list inside the same
 * drawer (chatSessionsPanelOpen) — no second layout state, no third column.
 * Selecting an agent starts a NEW conversation with it (decision 3) — the
 * caller wires `onSelect` to agent-store + handleNewChat.
 *
 * 0-1 agents (the common single-agent install) renders a static "talking to"
 * identity line instead of a chooser — a lonely one-item menu communicates
 * nothing a static label doesn't already say better.
 */
export function AgentPanel({ currentAgentId, onSelect }: AgentPanelProps) {
  const t = useTranslations('chat.agentPanel')
  const { agents, loading } = useAgents()

  if (loading || agents.length === 0) return null

  if (agents.length === 1) {
    const agent = agents[0]
    return (
      <div data-tour="chat.agent-picker" className="shrink-0 flex items-center gap-2.5 px-3 py-2.5 border-b border-border-subtle">
        <AgentAvatar agent={agent} size={28} />
        <div className="min-w-0">
          <p className="text-[9.5px] uppercase tracking-widest text-muted/70 font-semibold">{t('talkingTo')}</p>
          <p className="text-[13px] font-medium text-foreground/90 truncate">{agent.name}</p>
        </div>
      </div>
    )
  }

  return (
    <div data-tour="chat.agent-picker" className="shrink-0 border-b border-border-subtle">
      <div className="px-3 pt-2.5 pb-1">
        <span className="text-[10px] uppercase tracking-widest text-muted/80 font-semibold">{t('title')}</span>
      </div>
      <ul className="pb-1.5 max-h-48 overflow-y-auto">
        {agents.map((agent) => {
          const isActive = agent.id === currentAgentId || (currentAgentId === null && agent.default)
          return (
            <li key={agent.id}>
              <button
                onClick={() => onSelect(agent.id)}
                className={`nav-item w-full text-sm md:text-xs ${isActive ? 'nav-item-active' : ''}`}
                aria-current={isActive ? 'true' : undefined}
              >
                <AgentAvatar agent={agent} size={22} />
                <span className="flex-1 min-w-0 truncate text-left">{agent.name}</span>
                {isActive && <Check size={12} className="shrink-0" aria-label={t('activeAgent')} />}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
