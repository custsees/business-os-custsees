'use client'

import { useTranslations, useLocale } from 'next-intl'
import { Clock, Play, Pause, RotateCw, Bot, Send, Loader2 } from 'lucide-react'
import type { CronJob, CronRun, TelegramDestination, TelegramTarget } from '../hooks/useCronJobs'
import type { AgentDetail } from '@/features/agents-admin/hooks/useAgentFleet'
import { cronLabel } from '@/shared/constants/cron-taxonomy'
import type { Locale } from '@/i18n/config'
import { LOCALE_TAG } from '@/i18n/config'

interface CronJobCardProps {
  job: CronJob
  history?: CronRun[]
  agents: AgentDetail[]
  onOpen: () => void
  onAction: (id: string, action: 'run' | 'pause' | 'resume') => void
  delay: number
}

function isTarget(dest: TelegramDestination): dest is TelegramTarget {
  return typeof dest === 'object'
}

function defaultAgentId(agents: AgentDetail[]): string {
  return agents.find((a) => a.default)?.id ?? agents[0]?.id ?? ''
}

type CronT = (key: string, vars?: Record<string, string | number | Date>) => string

function formatNextRun(t: CronT, locale: Locale, iso: string): string {
  const d = new Date(iso)
  const now = Date.now()
  const diff = d.getTime() - now

  if (diff < 0) return t('overdue')
  if (diff < 60_000) return t('inLessThan1m')
  if (diff < 3_600_000) return t('inMinutes', { n: Math.floor(diff / 60_000) })
  if (diff < 86_400_000) return t('inHours', { n: Math.floor(diff / 3_600_000) })
  return d.toLocaleDateString(LOCALE_TAG[locale], { weekday: 'short', hour: '2-digit', minute: '2-digit' })
}

export function CronJobCard({ job, agents, onOpen, onAction, delay }: CronJobCardProps) {
  const t = useTranslations('ops.cronJobs')
  const locale = useLocale() as Locale

  const label = job.label ?? cronLabel(job.id)
  const isPaused = job.status === 'paused'
  const isRunning = job.status === 'running'
  const currentAgent = agents.find((a) => a.id === (job.agentId ?? defaultAgentId(agents)))

  return (
    <div
      className={`deck-card deck-fade-in flex flex-col gap-2.5 p-4 text-left cursor-pointer group ${isPaused ? 'opacity-70' : ''}`}
      style={{ animationDelay: `${delay}ms` }}
      onClick={onOpen}
    >
      <div className="flex items-center gap-2">
        <Clock className="size-4 shrink-0 text-primary" aria-hidden="true" />
        <span className="truncate text-sm font-semibold text-foreground">{label}</span>
        <span className={`deck-chip shrink-0 ml-auto ${isPaused ? 'deck-chip-demo' : ''}`}>
          {isPaused ? t('paused') : isRunning ? t('running') : t('active')}
        </span>
      </div>

      {job.prompt && <p className="line-clamp-2 text-xs text-muted leading-relaxed">{job.prompt}</p>}

      {job.connectedAction && <a href={`/capabilities?tab=integrations&action=${encodeURIComponent(job.connectedAction.id)}`} onClick={(event) => event.stopPropagation()} className="w-fit text-[11px] text-primary hover:underline">{t('connectedActionState', { name: job.connectedAction.name, state: t(`connectedActionStates.${job.connectedAction.state}`) })}</a>}

      <div className="flex items-center gap-2 text-[11px] text-muted font-mono">
        <span className="deck-chip">{job.schedule}</span>
        {job.next_run && !isPaused && (
          <span className="text-[10px] text-muted/80">
            {t('nextRun')}: {formatNextRun(t, locale, job.next_run)}
          </span>
        )}
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 pt-2 border-t border-border-subtle/50 text-[11px] text-muted">
        <div className="flex items-center gap-1.5 min-w-0">
          {currentAgent && (
            <span className="deck-chip flex items-center gap-1 text-[10px] truncate">
              <Bot size={10} className="text-primary" />
              <span className="truncate">{currentAgent.name}</span>
            </span>
          )}
          {job.telegram && job.telegram.length > 0 && (
            <span className="deck-chip flex items-center gap-1 text-[10px] shrink-0">
              <Send size={10} className="text-sky-400" />
              <span>Telegram</span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onAction(job.id, 'run')
          }}
          disabled={isRunning}
          className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-card-hover hover:bg-card-active text-foreground/80 hover:text-foreground transition-colors disabled:opacity-50 shrink-0"
          title={t('runNow')}
        >
          {isRunning ? <Loader2 size={11} className="animate-spin" /> : <Play size={11} />}
          <span>{isRunning ? t('running') : t('runNow')}</span>
        </button>
      </div>
    </div>
  )
}
