'use client'

import type { BoardLane } from '../../lib/board-model'
import { LANE_TIER_VAR } from '../../lib/board-model'
import type { AutonomyJobState } from '../../types'
import { LaneRail } from './LaneRail'
import { AlwaysOnBand } from './AlwaysOnBand'
import { JobCard } from './JobCard'
import { EmptyCell } from './EmptyCell'

interface LaneRowProps {
  lane: BoardLane
  stateByJobId: Map<string, AutonomyJobState>
  openJobId: string | null
  onToggle: (jobId: string) => void
  onOpenDrawer: (jobId: string) => void
  locale: 'es' | 'en'
  dimmedIds: Set<string> | null
  /** Jobs whose project has delivered work with nothing left open. Not
   * forwarded to AlwaysOnBand: always_on jobs never get a Build button and
   * so never carry a project, making them unable to qualify. */
  readyJobIds: Set<string>
  /** guided-tour epic PRP 03 — see JobCard's isTourAnchor doc. */
  anchorJobId: string | null
}

export function LaneRow({ lane, stateByJobId, openJobId, onToggle, onOpenDrawer, locale, dimmedIds, readyJobIds, anchorJobId }: LaneRowProps) {
  const hasBand = lane.autonomy === 'manual' && lane.alwaysOnJobs.length > 0
  const totalCount = lane.alwaysOnJobs.length + lane.cells.reduce((n, c) => n + c.jobs.length, 0)
  // Human-led (not Fully autonomous) carries the dark tier — PRP 28 Part 2
  // inverted the ramp's meaning from "darkness = machine ownership" to
  // "darkness = where a human's attention is needed."
  const ink = lane.autonomy === 'manual' ? 'inverted' : 'default'
  // Overriding just --card left every descendant that reads
  // --foreground/--muted/--border-subtle/--card-hover (JobCard,
  // LinkedArtifact, EmptyCell, the always-on band) resolving those against
  // the ACTIVE theme's defaults instead of "readable on a dark card" — in
  // light theme that's near-black text on a near-black card (PRP 28 Part 1).
  // Scoping the full set here fixes every consumer at once with no changes
  // to their JSX, the same way LaneRail's own `ink` prop already handles the
  // rail column. Card/hover/active are lighter mixes of the same department
  // hue as the row itself, for a coherent depth stack (PRP 28 Part 2).
  const laneOverride = lane.autonomy === 'manual'
    ? {
        '--card': 'color-mix(in srgb, var(--active-dept-color, var(--dept-operations)) 32%, black)',
        '--card-hover': 'color-mix(in srgb, var(--active-dept-color, var(--dept-operations)) 26%, black)',
        '--card-active': 'color-mix(in srgb, var(--active-dept-color, var(--dept-operations)) 36%, black)',
        '--foreground': 'var(--autonomy-tier-dark-ink)',
        '--muted': '#a1a1aa',
        '--border-subtle': 'rgba(255, 255, 255, 0.08)',
      } as React.CSSProperties
    : undefined

  return (
    <section
      className="rounded-xl border border-border-subtle overflow-hidden mb-3"
      style={{
        display: 'grid',
        gridTemplateColumns: '11.75rem repeat(4, minmax(0, 1fr))',
        background: LANE_TIER_VAR[lane.autonomy],
        ...laneOverride,
      }}
      aria-label={lane.autonomy}
    >
      <div style={{ gridRow: hasBand ? 'span 2' : 'span 1' }}>
        <LaneRail autonomy={lane.autonomy} count={totalCount} ink={ink} />
      </div>

      {hasBand && (
        <AlwaysOnBand
          jobs={lane.alwaysOnJobs}
          stateByJobId={stateByJobId}
          openJobId={openJobId}
          onToggle={onToggle}
          onOpenDrawer={onOpenDrawer}
          locale={locale}
          dimmedIds={dimmedIds}
          anchorJobId={anchorJobId}
        />
      )}

      {lane.cells.map((cell) => (
        <div key={cell.wave} className="p-2.5 border-b border-l border-border-subtle/40 space-y-2 last:border-b-0">
          {cell.jobs.length === 0 ? (
            <EmptyCell />
          ) : (
            cell.jobs.map((job) => {
              const dimmed = dimmedIds?.has(job.id) ?? false
              return (
                <div key={job.id} aria-hidden={dimmed || undefined} className={dimmed ? 'opacity-[0.14] pointer-events-none' : ''}>
                  <JobCard
                    job={job}
                    status={stateByJobId.get(job.id)?.status ?? 'not_started'}
                    state={stateByJobId.get(job.id)}
                    isOpen={openJobId === job.id}
                    onToggle={() => onToggle(job.id)}
                    onOpenDrawer={() => onOpenDrawer(job.id)}
                    locale={locale}
                    isReady={readyJobIds.has(job.id)}
                    isTourAnchor={job.id === anchorJobId}
                  />
                </div>
              )
            })
          )}
        </div>
      ))}
    </section>
  )
}
