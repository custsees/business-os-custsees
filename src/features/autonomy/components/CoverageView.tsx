'use client'

import { useEffect, useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import type { DeckOverview } from '@/features/deck/types'
import { useCatalog } from '../data/CatalogProvider'
import { unevidencedLiveJobs } from '../lib/progress'
import { useAutonomyState } from '../hooks/useAutonomyState'
import { isMcpToolEvidenceNotObserved, isMcpToolLinkDrifted } from '../lib/mcp-evidence-drift'

function ProgressBar({ value, total, className = '' }: { value: number; total: number; className?: string }) {
  const pct = total > 0 ? Math.round((100 * value) / total) : 0
  return (
    <div className={`h-1.5 w-full rounded-full bg-card-hover overflow-hidden ${className}`}>
      <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
    </div>
  )
}

export function CoverageView() {
  const t = useTranslations('autonomy.coverage')
  const locale = useLocale() === 'en' ? 'en' : 'es'
  const catalog = useCatalog()
  const { progress, stateByJobId, loading, error, canEdit } = useAutonomyState()
  const [overview, setOverview] = useState<DeckOverview | null>(null)

  useEffect(() => {
    if (!canEdit) return
    let mounted = true
    async function load() {
      try {
        const res = await fetch('/api/deck/overview')
        if (res.ok && mounted) setOverview(await res.json())
      } catch (e) {}
    }
    void load()
    return () => { mounted = false }
  }, [canEdit])

  if (loading || !progress) {
    return <div className="text-sm text-muted p-4">{t('loading')}</div>
  }
  if (error) {
    return <div className="text-sm text-error p-4">{t('loadError', { error })}</div>
  }

  const departments = catalog.getDepartments(locale)
  const allJobs = catalog.getJobs(locale)
  const unevidenced = unevidencedLiveJobs(allJobs, stateByJobId)
  const liveTotal = progress.live.evidenced + progress.live.selfReported

  // A 'tool' link is overloaded between a Connected Action id (short slug)
  // and a remote MCP qualified tool name (mcp__<server>__<tool>,
  // dapta-mcp-integration PRP 06 — reuses the existing kind, no new one).
  // The mcp__ prefix is what distinguishes which drift check applies.
  const drifted = overview?.inventory ? Array.from(stateByJobId.values()).filter(state => {
    if (state.status !== 'live' || !state.linkedRef) return false
    if (state.linkedKind === 'skill') {
      const s = overview.inventory!.skills.find(x => x.name === state.linkedRef)
      return s && s.invocations === 0
    }
    if (state.linkedKind === 'cron') {
      const c = overview.inventory!.crons.find(x => x.id === state.linkedRef)
      return c && c.lastStatus === 'error'
    }
    if (state.linkedKind === 'tool') {
      if (state.linkedRef.startsWith('mcp__')) {
        return isMcpToolLinkDrifted(overview.inventory!.mcpConnections, state.linkedRef)
      }
      const action = overview.inventory!.customActions?.find(x => x.id === state.linkedRef)
      return action !== undefined && !action.isActive
    }
    return false
  }).map(s => {
    const job = allJobs.find(j => j.id === s.jobId)
    return job ? { job, state: s } : null
  }).filter((x): x is { job: typeof allJobs[0], state: typeof stateByJobId extends Map<string, infer T> ? T : never } => x !== null) : []

  // "A Dapta tool with zero invocations may still be valid configured
  // evidence, but the UI labels it 'not observed yet' rather than claiming
  // runtime proof" (PRP 06) — deliberately NOT folded into `drifted` above:
  // the tool/connection is still genuinely there, just never called yet.
  const notObservedMcp = overview?.inventory ? Array.from(stateByJobId.values()).filter(state => {
    if (state.status !== 'live' || !state.linkedRef || state.linkedKind !== 'tool' || !state.linkedRef.startsWith('mcp__')) return false
    return isMcpToolEvidenceNotObserved(overview.inventory!.mcpConnections, state.linkedRef)
  }).map(s => {
    const job = allJobs.find(j => j.id === s.jobId)
    return job ? { job, state: s } : null
  }).filter((x): x is { job: typeof allJobs[0], state: typeof stateByJobId extends Map<string, infer T> ? T : never } => x !== null) : []

  return (
    <div className="space-y-4">
      <section className="solid-card p-5">
        <h2 className="text-sm font-semibold text-foreground/85 mb-1">{t('title')}</h2>
        <p className="text-2xl font-semibold text-foreground">
          {t('liveCount', { live: liveTotal, total: progress.total })}
        </p>
        <p className="text-xs text-muted/80 mt-1">
          {t('evidenceSplit', { evidenced: progress.live.evidenced, selfReported: progress.live.selfReported })}
        </p>
        <p className="text-[11px] text-muted/70 italic leading-relaxed mt-2">{t('jobLiveVsStaffingHint')}</p>
        <ProgressBar value={liveTotal} total={progress.total} className="mt-3" />
        <div className="mt-4 grid grid-cols-3 gap-3 text-center">
          <div>
            <p className="text-lg font-semibold text-foreground">{progress.byStatus.not_started}</p>
            <p className="text-[11px] text-muted/70">{t('statusNotStarted')}</p>
          </div>
          <div>
            <p className="text-lg font-semibold text-foreground">{progress.byStatus.in_development}</p>
            <p className="text-[11px] text-muted/70">{t('statusInDevelopment')}</p>
          </div>
          <div>
            <p className="text-lg font-semibold text-foreground">{progress.byStatus.live}</p>
            <p className="text-[11px] text-muted/70">{t('statusLive')}</p>
          </div>
        </div>
      </section>

      <section className="solid-card p-5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted/70 mb-3">{t('byDepartment')}</h3>
        <div className="space-y-3">
          {departments.map((dept) => {
            const d = progress.byDepartment[dept.id] ?? { total: 0, live: 0, inDevelopment: 0 }
            return (
              <div key={dept.id}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-foreground/85">{dept.name}</span>
                  <span className="text-muted/70">{t('liveOfTotal', { live: d.live, total: d.total })}</span>
                </div>
                <ProgressBar value={d.live} total={d.total} />
              </div>
            )
          })}
        </div>
      </section>

      <section className="solid-card p-5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted/70 mb-3">{t('byAutonomy')}</h3>
        <div className="space-y-3">
          {(['autonomous', 'assisted', 'manual'] as const).map((level) => {
            const a = progress.byAutonomy[level]
            return (
              <div key={level}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-foreground/85">{t(`autonomyLevel.${level}`)}</span>
                  <span className="text-muted/70">{t('liveOfTotal', { live: a.live, total: a.total })}</span>
                </div>
                <ProgressBar value={a.live} total={a.total} />
              </div>
            )
          })}
        </div>
      </section>

      {unevidenced.length > 0 && (
        <section className="solid-card p-5 border-amber-500/30">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-500/90 mb-2">
            {t('unevidencedTitle', { count: unevidenced.length })}
          </h3>
          <p className="text-xs text-muted/70 mb-3">{t('unevidencedHint')}</p>
          <ul className="space-y-1.5">
            {unevidenced.map((job) => (
              <li key={job.id} className="text-sm text-foreground/85 flex items-center justify-between">
                <span>{job.name}</span>
                <span className="text-[11px] text-muted/60">{job.department}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {drifted.length > 0 && (
        <section className="solid-card p-5 border-destructive/30">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-destructive/90 mb-2">
            {t('driftedTitle', { count: drifted.length })}
          </h3>
          <p className="text-xs text-muted/70 mb-3">{t('driftedHint')}</p>
          <ul className="space-y-1.5">
            {drifted.map(({ job }) => (
              <li key={job.id} className="text-sm text-foreground/85 flex items-center justify-between">
                <span>{job.name}</span>
                <span className="text-[11px] text-muted/60">{job.department}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {notObservedMcp.length > 0 && (
        <section className="solid-card p-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted/70 mb-2">
            {t('notObservedTitle', { count: notObservedMcp.length })}
          </h3>
          <p className="text-xs text-muted/70 mb-3">{t('notObservedHint')}</p>
          <ul className="space-y-1.5">
            {notObservedMcp.map(({ job }) => (
              <li key={job.id} className="text-sm text-foreground/85 flex items-center justify-between">
                <span>{job.name}</span>
                <span className="text-[11px] text-muted/60">{job.department}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
