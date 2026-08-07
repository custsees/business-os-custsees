'use client'

import { useTranslations } from 'next-intl'
import { ChevronDown, CheckCircle2 } from 'lucide-react'
import { getJobIcon } from '../../lib/icon-registry'
import type { Job } from '../../data'
import { useCatalog } from '../../data/CatalogProvider'
import { Pips } from './Pips'
import type { AutonomyJobState, AutonomyStatus } from '../../types'
import { LinkedArtifact } from './LinkedArtifact'

const STATUS_DOT_CLASS: Record<AutonomyStatus, string> = {
  not_started: 'bg-border',
  in_development: 'bg-warning',
  live: 'bg-success',
}

interface JobCardProps {
  job: Job
  status: AutonomyStatus
  state?: AutonomyJobState
  isOpen: boolean
  onToggle: () => void
  onOpenDrawer: () => void
  locale: 'es' | 'en'
  /** Every task filed under this job's project is closed — it's waiting on an
   * evidence link to go live (autonomy-task-loop-closure PRP 02). */
  isReady?: boolean
  /** True for exactly one card on the whole board — the "automate your
   * first job" tour's anchor (guided-tour epic, PRP 03). A duplicate
   * `data-tour` id on every one of 165 job cards would make querySelector
   * grab an arbitrary one; the caller (BoardView, via LaneRow/AlwaysOnBand)
   * computes which single job qualifies. */
  isTourAnchor?: boolean
}

export function JobCard({ job, status, state, isOpen, onToggle, onOpenDrawer, locale, isReady, isTourAnchor }: JobCardProps) {
  const t = useTranslations('autonomy.board')
  const catalog = useCatalog()
  const Icon = getJobIcon(job.icon)
  const isAlwaysOn = job.presentation === 'always_on'
  const stageName = job.wave ? catalog.getStages(locale).find((s) => s.wave === job.wave)?.name : null

  const cardClassName = 'card rounded-[10px] border border-border-subtle bg-card overflow-hidden'

  const body = (
    <>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="w-full flex items-center gap-2.5 p-3 text-left hover:bg-card-hover transition-colors"
      >
        <Icon size={18} className="shrink-0 text-muted" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div className="text-[12.5px] font-bold tracking-[-0.01em] text-foreground truncate">{job.name}</div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
            {isAlwaysOn ? (
              <span>{t('ongoing')}</span>
            ) : (
              <>
                <span>{job.wave} · {stageName}</span>
                <Pips n={job.wave} />
              </>
            )}
          </div>
        </div>
        {state?.linkedRef && state.linkedKind && state.linkedLabel && (
          <div className="shrink-0 flex items-center pr-1">
            <LinkedArtifact kind={state.linkedKind} label={state.linkedLabel} />
          </div>
        )}
        {isReady && (
          <span
            className="shrink-0 text-success flex items-center"
            role="img"
            aria-label={t('readyBadge')}
            title={t('readyBadge')}
          >
            <CheckCircle2 size={13} aria-hidden="true" />
          </span>
        )}
        <span
          className={`size-2 rounded-full shrink-0 ${STATUS_DOT_CLASS[status]}`}
          role="img"
          aria-label={t(`status.${status}`)}
          title={t(`status.${status}`)}
        />
        <ChevronDown
          size={16}
          className={`shrink-0 text-muted transition-transform motion-reduce:transition-none ${isOpen ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div className="px-3 pb-3 pt-0.5 border-t border-border-subtle/60">
          <p className="text-xs text-muted/90 leading-relaxed mt-2.5">{job.what_it_does}</p>

          {isAlwaysOn ? (
            <p className="mt-2.5 text-[11px] font-medium text-muted/70">{t('personOwnsThis')}</p>
          ) : job.blueprint_name ? (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <span className="chip text-[11px] font-medium px-2 py-1 rounded-md bg-card-hover text-muted">
                {job.blueprint_name}
              </span>
            </div>
          ) : null}

          <button
            type="button"
            onClick={onOpenDrawer}
            className="mt-3 text-xs font-medium text-primary hover:text-primary-hover transition-colors"
          >
            {t('moreDetail')} →
          </button>
        </div>
      )}
    </>
  )

  // Literal data-tour anchor (guided-tour epic PRP 03) — anchors.test.ts
  // scans src/ for the plain string `data-tour="autonomy.job-card"`; a
  // spread/computed attribute would silently stop being verified, so this
  // stays its own branch rather than a dynamic prop on a single shared <div>.
  if (isTourAnchor) {
    return (
      <div data-tour="autonomy.job-card" className={cardClassName}>
        {body}
      </div>
    )
  }

  return <div className={cardClassName}>{body}</div>
}
