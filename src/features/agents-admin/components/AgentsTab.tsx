'use client'
import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Bot, Plus } from 'lucide-react'
import { useAgentFleet } from '../hooks/useAgentFleet'
import { AgentCard } from './AgentCard'
import { NewAgentForm } from './NewAgentForm'

export function AgentsTab() {
  const t = useTranslations('settings.agents')
  const { loading, agents, capabilities, models, efforts, updateAgent, createAgent, disableAgent } = useAgentFleet()
  const [creating, setCreating] = useState(false)

  return (
    <section className="solid-card overflow-hidden">
      <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Bot size={16} className="text-muted" />
            <h2 className="text-sm font-semibold text-foreground/85">{t('title')}</h2>
          </div>
          <p className="text-xs text-muted/80 mt-1">{t('subtitle')}</p>
        </div>
        {!creating && !loading && (
          <button
            onClick={() => setCreating(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium bg-primary/15 text-primary hover:bg-primary/20 transition-colors shrink-0"
          >
            <Plus size={12} />
            {t('newAgent')}
          </button>
        )}
      </div>

      <div className="p-5">
        {loading ? (
          <div className="flex items-center gap-2 text-xs text-muted/80 py-8 justify-center">
            <span className="w-3 h-3 border border-border-accent border-t-white/50 rounded-full animate-spin" />
            <span>{t('loading')}</span>
          </div>
        ) : (
          <div className="space-y-3">
            {creating && (
              <NewAgentForm
                capabilities={capabilities}
                models={models}
                efforts={efforts}
                onCreate={createAgent}
                onDone={() => setCreating(false)}
              />
            )}
            {agents.length === 0 && !creating ? (
              <p className="text-xs text-muted/60 text-center py-8">{t('none')}</p>
            ) : (
              agents.map((agent) => (
                <AgentCard
                  key={agent.id}
                  agent={agent}
                  capabilities={capabilities}
                  models={models}
                  efforts={efforts}
                  onUpdate={updateAgent}
                  onDisable={disableAgent}
                />
              ))
            )}
          </div>
        )}
      </div>
    </section>
  )
}
