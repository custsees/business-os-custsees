'use client'
import { useEffect, useRef } from 'react'
import { useTranslations } from 'next-intl'
import { Users, Check } from 'lucide-react'
import { useAgents } from '../hooks/useAgents'

interface Props {
  currentAgentId: string | null
  onSelect: (agentId: string) => void
  onClose: () => void
}

/**
 * Dropdown de agentes disponibles (multi-agent epic, PRP 04) — solo tiene
 * sentido mostrarlo cuando hay más de uno visible para este rol; con 0-1
 * agentes (el caso común: sin agents.json, o un member con un solo agente
 * permitido) el caller de este componente debe ocultar el botón que lo abre.
 */
export function AgentPicker({ currentAgentId, onSelect, onClose }: Props) {
  const t = useTranslations('chat.agentPicker')
  const { agents, loading } = useAgents()
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [onClose])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  return (
    <div
      ref={ref}
      className="absolute bottom-full left-0 mb-2 w-full bg-card/96 backdrop-blur-xl border border-border rounded-2xl shadow-[0_-4px_6px_-2px_rgba(0,0,0,0.35),0_-16px_48px_rgba(0,0,0,0.75)] overflow-hidden z-50"
    >
      <div className="flex items-center gap-2 px-3.5 py-2 border-b border-border-subtle bg-card/40">
        <div className="w-4 h-4 rounded-md bg-brand/15 flex items-center justify-center">
          <Users size={9} className="text-brand-ink" />
        </div>
        <span className="text-[10px] text-muted uppercase tracking-widest font-semibold">{t('title')}</span>
      </div>

      {loading ? (
        <div className="py-4 px-3.5 text-xs text-muted/80 text-center">{t('loading')}</div>
      ) : agents.length === 0 ? (
        <div className="py-4 px-3.5 text-xs text-muted/80 text-center">{t('loadFailed')}</div>
      ) : (
        <ul className="py-1 max-h-72 overflow-y-auto overscroll-contain">
          {agents.map((agent) => {
            const isCurrent = agent.id === currentAgentId || (currentAgentId === null && agent.default)
            return (
              <li key={agent.id}>
                <button
                  onMouseDown={(e) => { e.preventDefault(); onSelect(agent.id) }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-card-hover`}
                >
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    isCurrent ? 'bg-brand/20 text-brand-ink' : 'bg-card-active text-muted'
                  }`}>
                    <Users size={15} strokeWidth={1.75} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="block text-[13px] font-semibold text-foreground">{agent.name}</span>
                    {agent.description && (
                      <span className="block text-[11px] text-muted/80 truncate mt-0.5">{agent.description}</span>
                    )}
                  </div>
                  {isCurrent && <Check size={14} className="shrink-0 text-brand-ink" aria-label={t('activeAgent')} />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
