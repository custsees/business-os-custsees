'use client'

import { useMemo } from 'react'
import { useTranslations } from 'next-intl'
import { useCronJobs, useCronHistory } from '../hooks/useCronJobs'
import { CronJobCard } from './CronJobCard'
import { CronJobDetailModal } from './CronJobDetailModal'
import { NewCronJobModal } from './NewCronJobModal'
import { RefreshCw, WifiOff, MessageCircle, Plus } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useAskAgent } from '@/shared/hooks/useAskAgent'
import { useAgentFleet } from '@/features/agents-admin/hooks/useAgentFleet'
import { CatalogToolbar } from '@/features/deck/components/library/CatalogToolbar'
import { EmptyCatalog } from '@/features/deck/components/library/EmptyCatalog'
import { useCapabilitiesParams } from '@/features/capabilities/hooks/useCapabilitiesParams'
import { cronLabel } from '@/shared/constants/cron-taxonomy'
import { AutomationEmptyState } from './AutomationEmptyState'

export function CronJobList() {
  const t = useTranslations('ops.cronJobs')
  const tLib = useTranslations('deck.library')
  const { jobs, loading, error, offline, offlineReason, configuredUrl, upstreamStatus, detail, tz, refetch, runAction, createJob, updateJob, removeJob } = useCronJobs()
  const { historyByJob, refetch: refetchHistory } = useCronHistory()
  const { agents } = useAgentFleet()
  const { isOwner } = useAuth()
  const askAgent = useAskAgent()
  const { params, setParams } = useCapabilitiesParams('automations')

  const q = params.get('q') ?? ''
  const status = params.get('status')
  const agentFilter = params.get('agent')
  const categoryFilter = params.get('cat')
  const sort = params.get('sort') ?? 'name'
  const item = params.get('item')
  const isCreating = params.get('action') === 'new'

  const agentOptions = useMemo(() => agents.map((a) => ({ id: a.id, label: a.name })), [agents])
  const categoryOptions = useMemo(() => {
    const cats = Array.from(new Set(jobs.map((j) => j.category).filter((c): c is string => Boolean(c))))
    return cats.map((c) => ({ id: c, label: c }))
  }, [jobs])

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const list = jobs.filter((j) => {
      if (status && j.status !== status) return false
      if (agentFilter && (j.agentId ?? 'default') !== agentFilter) return false
      if (categoryFilter && j.category !== categoryFilter) return false
      if (!needle) return true
      const label = j.label ?? cronLabel(j.id)
      return `${label} ${j.id} ${j.prompt} ${j.schedule} ${j.category ?? ''}`.toLowerCase().includes(needle)
    })

    if (sort === 'schedule') list.sort((a, b) => a.schedule.localeCompare(b.schedule))
    else if (sort === 'status') list.sort((a, b) => a.status.localeCompare(b.status))
    else list.sort((a, b) => (a.label ?? cronLabel(a.id)).localeCompare(b.label ?? cronLabel(b.id)))
    return list
  }, [jobs, q, status, agentFilter, categoryFilter, sort])

  const openJob = item ? jobs.find((j) => j.id === item) : undefined

  const handleRefresh = () => {
    refetch()
    refetchHistory()
  }

  if (loading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="deck-card deck-skeleton h-[150px]" />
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
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <p className="text-xs text-muted">
          {jobs.length > 0
            ? t('jobsSummary', { jobs: jobs.length, active: jobs.filter((j) => j.status === 'active').length })
            : t('noJobsConfigured')}
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-card-hover hover:bg-card-active text-muted hover:text-foreground transition-colors"
          >
            <RefreshCw size={12} />
            {t('refresh')}
          </button>
          <button
            type="button"
            onClick={() => setParams({ action: 'new' })}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors shadow-sm shrink-0"
          >
            <Plus size={14} />
            {t('addJob')}
          </button>
        </div>
      </div>

      {jobs.length === 0 ? (
        <AutomationEmptyState onCreate={() => setParams({ action: 'new' })} />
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
                  { id: 'active', label: t('active') },
                  { id: 'paused', label: t('paused') },
                  { id: 'running', label: t('running') },
                ],
                value: status,
                onChange: (v) => setParams({ status: v }),
              },
              ...(categoryOptions.length > 0
                ? [
                    {
                      id: 'cat',
                      options: categoryOptions,
                      value: categoryFilter,
                      onChange: (v: string | null) => setParams({ cat: v }),
                    },
                  ]
                : []),
              ...(agentOptions.length > 0
                ? [
                    {
                      id: 'agent',
                      options: agentOptions,
                      value: agentFilter,
                      onChange: (v: string | null) => setParams({ agent: v }),
                    },
                  ]
                : []),
            ]}
            sort={{
              options: [
                { id: 'name', label: tLib('sortName') },
                { id: 'schedule', label: t('schedule') },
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
              {filtered.map((job, i) => (
                <CronJobCard
                  key={job.id}
                  job={job}
                  history={historyByJob[job.id]}
                  agents={agents}
                  delay={i * 40}
                  onOpen={() => setParams({ item: job.id })}
                  onAction={runAction}
                />
              ))}
            </div>
          )}
        </>
      )}

      {openJob && (
        <CronJobDetailModal
          job={openJob}
          history={historyByJob[openJob.id]}
          agents={agents}
          onClose={() => setParams({ item: null })}
          onAction={runAction}
          onUpdate={updateJob}
          onDelete={removeJob}
          timeZone={tz}
        />
      )}

      {isCreating && (
        <NewCronJobModal
          onCreate={createJob}
          onDone={() => setParams({ action: null })}
          timeZone={tz}
        />
      )}
    </div>
  )
}
