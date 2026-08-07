'use client'

import { useTranslations } from 'next-intl'
import type { Job } from '../../data'
import type { AutonomyJobState } from '../../types'
import { JobCard } from './JobCard'

/**
 * Full-width band spanning all 4 stage columns, inside the manual lane only
 * — an explicit deviation from the source (chart-spec §4/§9's original
 * distributes always_on jobs across stage columns, which reads as a stage
 * assignment they do not have). No always_on job ever renders inside a
 * stage cell.
 *
 * The manual lane is always the dark tier (PRP 28 Part 2, every department
 * and both app themes), so this band's own label is hardcoded white rather
 * than `text-muted` — `--muted` inside that lane is a mid-gray meant for
 * body/caption text, not a low-emphasis label sitting directly on the
 * darkest fill on the page.
 */
interface AlwaysOnBandProps {
  jobs: Job[]
  stateByJobId: Map<string, AutonomyJobState>
  openJobId: string | null
  onToggle: (jobId: string) => void
  onOpenDrawer: (jobId: string) => void
  locale: 'es' | 'en'
  dimmedIds: Set<string> | null
  /** guided-tour epic PRP 03 — see JobCard's isTourAnchor doc. */
  anchorJobId: string | null
}

export function AlwaysOnBand({ jobs, stateByJobId, openJobId, onToggle, onOpenDrawer, locale, dimmedIds, anchorJobId }: AlwaysOnBandProps) {
  const t = useTranslations('autonomy.board')
  if (jobs.length === 0) return null

  return (
    <div data-tour="autonomy.always-on-band" className="col-span-4 border-b border-border-subtle/60 bg-background/40 p-3">
      <div className="text-[10px] font-extrabold uppercase tracking-[0.11em] text-white/70 mb-2">
        {t('alwaysOnBand')}
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {jobs.map((job) => {
          const dimmed = dimmedIds?.has(job.id) ?? false
          return (
            <div
              key={job.id}
              aria-hidden={dimmed || undefined}
              className={dimmed ? 'opacity-[0.14] pointer-events-none' : ''}
            >
              <JobCard
                job={job}
                status={stateByJobId.get(job.id)?.status ?? 'not_started'}
                state={stateByJobId.get(job.id)}
                isOpen={openJobId === job.id}
                onToggle={() => onToggle(job.id)}
                onOpenDrawer={() => onOpenDrawer(job.id)}
                locale={locale}
                isTourAnchor={job.id === anchorJobId}
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}
