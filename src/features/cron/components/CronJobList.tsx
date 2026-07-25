'use client'
import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { useCronJobs, useCronHistory } from '../hooks/useCronJobs'
import { CronJobCard } from './CronJobCard'
import { RefreshCw, WifiOff, MessageCircle, Plus, Loader2 } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useAskAgent } from '@/shared/hooks/useAskAgent'
import { useAgentFleet } from '@/features/agents-admin/hooks/useAgentFleet'

// "Briefing diario" -> "briefing-diario"; strips anything not alnum/space/dash.
function slugify(label: string): string {
  return label
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '') // strip accents
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 40) || 'job'
}

function newJobId(label: string): string {
  const hash = Math.random().toString(36).slice(2, 8)
  return `custom-${slugify(label)}-${hash}`
}

function AddJobForm({ onCreate, onDone }: { onCreate: ReturnType<typeof useCronJobs>['createJob']; onDone: () => void }) {
  const t = useTranslations('ops.cronJobs')
  const [label, setLabel] = useState('')
  const [schedule, setSchedule] = useState('')
  const [prompt, setPrompt] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleCreate = async () => {
    setSaving(true)
    setError(null)
    const result = await onCreate({ id: newJobId(label), label, schedule, prompt })
    setSaving(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    onDone()
  }

  return (
    <div className="bg-card backdrop-blur-xl border border-border rounded-xl p-4 space-y-2.5">
      <p className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('newJob')}</p>
      <div>
        <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldLabel')}</label>
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder={t('fieldLabelPlaceholder')}
          className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
        />
      </div>
      <div>
        <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldSchedule')}</label>
        <input
          type="text"
          value={schedule}
          onChange={(e) => setSchedule(e.target.value)}
          placeholder="*/30 * * * *"
          className="mt-1 w-full text-[11px] font-mono bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
        />
      </div>
      <div>
        <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldPrompt')}</label>
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={4}
          placeholder={t('fieldPromptPlaceholder')}
          className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 font-mono resize-y focus:outline-none focus:ring-1 focus:ring-primary/50"
        />
      </div>
      {error && <p className="text-[11px] text-red-400/80">{error}</p>}
      <div className="flex items-center gap-2">
        <button
          onClick={handleCreate}
          disabled={saving || !label.trim() || !schedule.trim() || !prompt.trim()}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium bg-primary/15 text-primary hover:bg-primary/20 transition-colors disabled:opacity-50 disabled:pointer-events-none"
        >
          {saving && <Loader2 size={12} className="animate-spin" />}
          {t('create')}
        </button>
        <button
          onClick={onDone}
          className="px-3 py-1.5 rounded-lg text-[11px] font-medium text-muted hover:text-foreground/85 transition-colors"
        >
          {t('cancel')}
        </button>
      </div>
    </div>
  )
}

export function CronJobList() {
  const t = useTranslations('ops.cronJobs')
  const { jobs, loading, error, offline, offlineReason, configuredUrl, upstreamStatus, detail, refetch, runAction, createJob, updateJob, removeJob } = useCronJobs()
  const { historyByJob, loading: historyLoading, refetch: refetchHistory } = useCronHistory()
  const { agents } = useAgentFleet()
  const { isOwner } = useAuth()
  const askAgent = useAskAgent()
  const [adding, setAdding] = useState(false)

  const handleRefresh = () => {
    refetch()
    refetchHistory()
  }

  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-36 rounded-xl bg-card animate-pulse" />
        ))}
      </div>
    )
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <p className="text-sm text-red-400/60">{t('loadFailed')}</p>
        <p className="text-xs text-muted/80 mt-1">{error}</p>
        <button
          onClick={handleRefresh}
          className="mt-3 text-xs text-muted hover:text-foreground/75 flex items-center gap-1.5 mx-auto"
        >
          <RefreshCw size={12} />
          {t('retry')}
        </button>
      </div>
    )
  }

  if (offline) {
    const reasonLabel =
      offlineReason === 'connection_refused'
        ? t('reasonConnectionRefused')
        : offlineReason === 'timeout'
          ? t('reasonTimeout')
          : offlineReason === 'unauthorized'
            ? t('reasonTokenMismatch')
            : offlineReason === 'missing_token'
              ? t('reasonMissingToken')
              : t('reasonUnreachable')

    return (
      <div className="text-center py-12">
        <WifiOff size={24} className="mx-auto text-muted/60 mb-3" />
        <p className="text-sm text-muted">{t('bridgeUnreachable')}</p>
        <p className="text-xs text-muted/70 mt-1">
          {reasonLabel}
          {upstreamStatus ? ` · HTTP ${upstreamStatus}` : ''}
          {configuredUrl ? ` · ${configuredUrl}` : ''}
        </p>
        {detail && (
          <p className="mx-auto mt-2 max-w-md break-words font-mono text-[10px] text-muted/60">
            {detail}
          </p>
        )}
        <div className="mt-3 flex items-center justify-center gap-3">
          <button
            onClick={handleRefresh}
            className="text-xs text-muted hover:text-foreground/75 flex items-center gap-1.5"
          >
            <RefreshCw size={12} />
            {t('retry')}
          </button>
          {isOwner && (
            <button
              onClick={() => askAgent(t('askAgentDraft'))}
              className="text-xs text-primary hover:text-primary/80 flex items-center gap-1.5"
              title={t('askAgentTitle')}
            >
              <MessageCircle size={12} />
              {t('askInChat')}
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs text-muted/80">
          {jobs.length > 0
            ? <>
                {t('jobsSummary', { jobs: jobs.length, active: jobs.filter((j) => j.status === 'active').length })}
                {!historyLoading && Object.keys(historyByJob).length > 0 && (
                  <span className="text-muted/60"> — {t('historyLoaded')}</span>
                )}
              </>
            : t('noJobsConfigured')}
        </p>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setAdding(!adding)}
            className={`flex items-center gap-1.5 text-xs transition-colors ${adding ? 'text-primary' : 'text-muted/80 hover:text-foreground/70'}`}
          >
            <Plus size={12} />
            {t('addJob')}
          </button>
          <button
            onClick={handleRefresh}
            className="text-xs text-muted/80 hover:text-foreground/70 flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw size={11} />
            {t('refresh')}
          </button>
        </div>
      </div>
      {adding && <AddJobForm onCreate={createJob} onDone={() => setAdding(false)} />}
      {jobs.map((job) => (
        <CronJobCard
          key={job.id}
          job={job}
          history={historyByJob[job.id]}
          agents={agents}
          onAction={runAction}
          onUpdate={updateJob}
          onDelete={removeJob}
        />
      ))}
    </div>
  )
}
