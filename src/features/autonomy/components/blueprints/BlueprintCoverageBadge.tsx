'use client'

import { useTranslations } from 'next-intl'
import { CheckCircle2, Clock, CircleDashed, Bot, Wrench, Calendar, Briefcase } from 'lucide-react'
import type { BlueprintCoverageResult, FulfillmentLink } from '../../lib/suggest-blueprint-coverage'

interface BlueprintCoverageBadgeProps {
  coverage?: BlueprintCoverageResult
  /** False when fleet inventory couldn't be checked (member session, or
   * daemon offline) — an 'unfulfilled' status is then unconfirmed, not
   * evidence the blueprint isn't implemented, and reads as such. */
  hasInventory?: boolean
  /** Count of this blueprint's owned catalog jobs currently `status: 'live'`
   * on the Autonomy Board, out of the jobs it owns total. Staffing (this
   * badge's status pill) and job-level automation proof are tracked
   * independently — an agent can be declared/active ('filled') while none
   * of its jobs have been linked as live yet. Rendered only when
   * `jobsTotal` is provided and > 0, so a blueprint with no owned jobs
   * doesn't show a confusing "0/0". */
  jobsLive?: number
  jobsTotal?: number
  /** True for the same single blueprint BlueprintCard/BlueprintsView marks
   * as their tour anchor (guided-tour epic, PRP 05) — see JobCard's
   * isTourAnchor doc (PRP 03) for why this can't just be stamped on every
   * badge. */
  isTourAnchor?: boolean
}

function getLinkIcon(kind: FulfillmentLink['kind']) {
  switch (kind) {
    case 'agent':
      return Bot
    case 'skill':
      return Wrench
    case 'cron':
      return Calendar
    case 'job':
      return Briefcase
  }
}

export function BlueprintCoverageBadge({ coverage, hasInventory = true, jobsLive, jobsTotal, isTourAnchor }: BlueprintCoverageBadgeProps) {
  const t = useTranslations('autonomy.blueprints.coverage')

  if (!coverage) return null

  const { status, links } = coverage
  const firstLink = links[0]
  const isUnknown = status === 'unfulfilled' && !hasInventory

  const body = (
    <>
      {/* Status Pill — decision 6 (epic README): filled/in progress/open,
          the hiring-report vocabulary docs/AGENT-TAXONOMY.md §4 describes,
          replacing deployed/planned/unfulfilled. The underlying
          CoverageStatus values ('deployed'/'planned'/'unfulfilled') are
          unchanged data-layer vocabulary — only the displayed text/i18n
          keys are reframed here. */}
      {status === 'deployed' && (
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 shadow-2xs">
          <CheckCircle2 className="size-3 text-emerald-500 shrink-0" />
          {t('statusFilled')}
        </span>
      )}

      {status === 'planned' && (
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-600 dark:text-amber-400 shadow-2xs">
          <Clock className="size-3 text-amber-500 shrink-0" />
          {t('statusInProgress')}
        </span>
      )}

      {status === 'unfulfilled' && (
        <span
          className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-muted/10 px-2 py-0.5 font-mono text-[10px] font-medium text-muted/70"
          title={isUnknown ? t('unknownHint') : undefined}
        >
          <CircleDashed className="size-3 text-muted/60 shrink-0" />
          {isUnknown ? t('statusUnknown') : t('statusOpen')}
        </span>
      )}

      {/* Linked Fleet Detail Pill (if filled/in progress) */}
      {firstLink && (
        <div className="flex items-center gap-1 font-mono text-[9px] text-muted max-w-[130px] truncate" title={t('filledBy', { label: firstLink.label })}>
          {(() => {
            const Icon = getLinkIcon(firstLink.kind)
            return <Icon className="size-2.5 shrink-0 opacity-70" />
          })()}
          <span className="truncate">{firstLink.label}</span>
        </div>
      )}

      {/* Jobs-live rollup — kept visually separate from the status pill
          above so "filled" (staffed) never reads as "done" (proven live);
          see the drawer's jobsLiveHint caption for the fuller explanation. */}
      {jobsTotal !== undefined && jobsTotal > 0 && (
        <span className="font-mono text-[9px] text-muted/80">
          {t('jobsLiveRollup', { live: jobsLive ?? 0, total: jobsTotal })}
        </span>
      )}
    </>
  )

  // Literal data-tour anchor (guided-tour epic PRP 05) — anchors.test.ts
  // scans src/ for the plain string `data-tour="blueprints.coverage-badge"`;
  // a computed/spread attribute would silently stop being verified, so
  // this stays its own branch rather than a dynamic prop on a single shared div.
  if (isTourAnchor) {
    return <div data-tour="blueprints.coverage-badge" className="flex flex-col items-end gap-1">{body}</div>
  }

  return <div className="flex flex-col items-end gap-1">{body}</div>
}
