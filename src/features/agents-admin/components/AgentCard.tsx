'use client'

import { useTranslations } from 'next-intl'
import { Star, Wrench, Zap, Bot, Sparkles, Blocks } from 'lucide-react'
import type { AgentDetail } from '../hooks/useAgentFleet'
import { AgentAvatar } from '@/shared/components/AgentAvatar'

interface AgentCardProps {
  agent: AgentDetail
  onOpen: () => void
  delay: number
  /** Display name of the catalog's recommended model, when it differs from this agent's — never auto-applied, just a hint (PRP 26). */
  recommendedModelName?: string
}

export function AgentCard({ agent, onOpen, delay, recommendedModelName }: AgentCardProps) {
  const t = useTranslations('settings.agents')

  return (
    <button
      type="button"
      onClick={onOpen}
      className={`deck-card deck-fade-in flex flex-col gap-2 p-4 text-left ${!agent.isActive ? 'opacity-65' : ''}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-center gap-2">
        <AgentAvatar agent={agent} size={24} />
        <span className="truncate text-sm font-semibold text-foreground">{agent.name}</span>
        {agent.default && (
          <span className="deck-chip deck-chip-demo flex items-center gap-1 shrink-0">
            <Star size={10} className="fill-current text-amber-400" />
            {t('default')}
          </span>
        )}
        {!agent.isActive && (
          <span className="deck-chip shrink-0 text-muted">{t('disabled')}</span>
        )}
        <span className="deck-chip shrink-0 ml-auto">{agent.model}</span>
      </div>

      {recommendedModelName && (
        <span className="flex items-center gap-1 text-[10px] text-amber-400/90 -mt-1">
          <Sparkles size={10} />
          {t('newerModelAvailable', { model: recommendedModelName })}
        </span>
      )}

      {agent.description ? (
        <p className="line-clamp-2 text-xs text-muted">{agent.description}</p>
      ) : agent.persona ? (
        <p className="line-clamp-2 font-mono text-[11px] text-muted/70">{agent.persona}</p>
      ) : null}

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-2 border-t border-border-subtle/50 text-[11px] text-muted">
        <div className="flex items-center gap-1">
          <Wrench className="size-3 text-primary" aria-hidden="true" />
          <span>
            {agent.tools === null
              ? t('fieldUnrestricted')
              : `${agent.effectiveAllowedTools.length} tools`}
          </span>
        </div>
        {agent.skills && agent.skills.length > 0 && (
          <div className="flex items-center gap-1">
            <Zap className="size-3 text-primary" aria-hidden="true" />
            <span>{agent.skills.length} skills</span>
          </div>
        )}
        {agent.blueprintIds && agent.blueprintIds.length > 0 && (
          <div className="flex items-center gap-1">
            <Blocks className="size-3 text-primary" aria-hidden="true" />
            <span>{t('builtFromCount', { count: agent.blueprintIds.length })}</span>
          </div>
        )}
        {agent.canDelegateTo && agent.canDelegateTo.length > 0 && (
          <div className="flex items-center gap-1">
            <Bot className="size-3 text-primary" aria-hidden="true" />
            <span>{agent.canDelegateTo.length} delega</span>
          </div>
        )}
        <div className="ml-auto flex items-center gap-1">
          {agent.visibleToRoles.map((r) => (
            <span key={r} className="text-[10px] uppercase font-mono px-1 rounded bg-card-hover text-muted" title={`Visible for ${r}`}>
              {r[0]}
            </span>
          ))}
        </div>
      </div>
    </button>
  )
}
