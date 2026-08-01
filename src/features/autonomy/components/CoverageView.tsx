'use client'

import { useTranslations, useLocale } from 'next-intl'
import { getDepartments, getJobs } from '../data'
import { unevidencedLiveJobs } from '../lib/progress'
import { useAutonomyState } from '../hooks/useAutonomyState'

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
  const { progress, stateByJobId, loading, error } = useAutonomyState()

  if (loading || !progress) {
    return <div className="text-sm text-muted p-4">{t('loading')}</div>
  }
  if (error) {
    return <div className="text-sm text-error p-4">{t('loadError', { error })}</div>
  }

  const departments = getDepartments(locale)
  const unevidenced = unevidencedLiveJobs(getJobs(locale), stateByJobId)
  const liveTotal = progress.live.evidenced + progress.live.selfReported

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
    </div>
  )
}
