'use client'
import { useTranslations } from 'next-intl'
import { Bot } from 'lucide-react'
import { useAgentFleet } from '../hooks/useAgentFleet'
import { AgentCard } from './AgentCard'

export function AgentsTab() {
  const t = useTranslations('settings.agents')
  const { loading, agents, capabilities, models, efforts, updateAgent } = useAgentFleet()

  return (
    <section className="solid-card overflow-hidden">
      <div className="px-5 py-4 border-b border-border-subtle">
        <div className="flex items-center gap-2">
          <Bot size={16} className="text-muted" />
          <h2 className="text-sm font-semibold text-foreground/85">{t('title')}</h2>
        </div>
        <p className="text-xs text-muted/80 mt-1">{t('subtitle')}</p>
      </div>

      <div className="p-5">
        {loading ? (
          <div className="flex items-center gap-2 text-xs text-muted/80 py-8 justify-center">
            <span className="w-3 h-3 border border-border-accent border-t-white/50 rounded-full animate-spin" />
            <span>{t('loading')}</span>
          </div>
        ) : agents.length === 0 ? (
          <p className="text-xs text-muted/60 text-center py-8">{t('none')}</p>
        ) : (
          <div className="space-y-3">
            {agents.map((agent) => (
              <AgentCard
                key={agent.id}
                agent={agent}
                capabilities={capabilities}
                models={models}
                efforts={efforts}
                onUpdate={updateAgent}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
