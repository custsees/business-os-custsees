'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { PlayIcon, Loader2Icon, ArrowRightIcon } from 'lucide-react'
import { useAskAgent } from '@/shared/hooks/useAskAgent'
import { buildJobBrief } from '../../lib/job-brief'
import { nextStatusForBuild } from '../../lib/build-status'
import type { Job } from '../../data'
import type { AutonomyJobState } from '../../types'
import type { ProjectWithCount } from '@/features/projects/hooks/useProjects'

interface BuildJobButtonProps {
  job: Job
  state: AutonomyJobState | undefined
  /** The project this job's work is filed under, once one exists. */
  project: ProjectWithCount | null
  /** Runs the PATCH. MUST reject on failure — this component relies on that to
   * stay on the page instead of navigating into an empty chat (F4). */
  onBuild: (opts: { status?: 'in_development' }) => Promise<void>
}

export function BuildJobButton({ job, state, project, onBuild }: BuildJobButtonProps) {
  const t = useTranslations('autonomy.build')
  const locale = useLocale() as 'es' | 'en'
  const askAgent = useAskAgent()
  const [loading, setLoading] = useState(false)
  const [confirming, setConfirming] = useState(false)

  const decision = nextStatusForBuild(state?.status ?? 'not_started')

  const openCount = project?.open_task_count ?? 0
  const totalCount = project?.total_task_count ?? 0
  // Work still in flight ⇒ the useful default action is looking at it, not
  // filing a second set of the same tasks. A project whose tasks are all
  // finished (0 open, N total) reads as a completed phase instead, so building
  // the next one stays the primary action there — the brief still carries the
  // do-not-duplicate warning either way.
  const hasOpenWork = openCount > 0

  async function run() {
    setLoading(true)
    try {
      await onBuild({ status: decision.status })
      // Only navigate once the write actually succeeded.
      askAgent(buildJobBrief(job, locale, totalCount > 0 ? { open: openCount, total: totalCount } : undefined))
    } catch {
      // BoardView already surfaced the toast; stay put.
    } finally {
      setLoading(false)
      setConfirming(false)
    }
  }

  function handleClick() {
    if (decision.needsConfirm) {
      setConfirming(true)
      return
    }
    void run()
  }

  const primaryClass =
    'w-full flex items-center justify-center text-[13px] font-medium px-4 py-2 rounded-md bg-primary text-white hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors'

  return (
    <>
      {hasOpenWork ? (
        <>
          <Link href={project ? `/board?project=${project.id}` : '/board'} className={primaryClass}>
            <ArrowRightIcon className="w-4 h-4 mr-2" />
            {t('viewTasks', { count: openCount })}
          </Link>
          <button
            type="button"
            onClick={handleClick}
            disabled={loading}
            className="mt-2 w-full flex items-center justify-center text-[11px] font-medium px-3 py-1.5 rounded-md text-muted hover:text-foreground/85 hover:bg-card-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? <Loader2Icon className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : null}
            {loading ? t('building') : t('rebrief')}
          </button>
        </>
      ) : (
        <>
          <button type="button" onClick={handleClick} disabled={loading} className={primaryClass}>
            {loading ? <Loader2Icon className="w-4 h-4 mr-2 animate-spin" /> : <PlayIcon className="w-4 h-4 mr-2" />}
            {loading ? t('building') : t('cta')}
          </button>
          {totalCount > 0 && (
            <p className="mt-2 text-center text-[11px] text-muted">{t('tasksDone', { count: totalCount })}</p>
          )}
        </>
      )}

      {confirming && (
        <div className="mt-2.5 rounded-md border border-warning/30 bg-warning/5 p-2.5">
          <p className="text-[11px] text-foreground/85">{t('confirmLiveRebuild')}</p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => void run()}
              className="text-[11px] font-medium px-2 py-1 rounded-md bg-primary text-white"
            >
              {t('rebuild')}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="text-[11px] font-medium px-2 py-1 rounded-md text-muted hover:text-foreground/85"
            >
              {t('cancel')}
            </button>
          </div>
        </div>
      )}
    </>
  )
}
