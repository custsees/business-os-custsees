'use client'

import type { BoardLane } from '../../lib/board-model'
import type { AutonomyJobState } from '../../types'
import { LaneRail } from './LaneRail'
import { AlwaysOnBand } from './AlwaysOnBand'
import { JobCard } from './JobCard'
import { EmptyCell } from './EmptyCell'

const LANE_VAR: Record<BoardLane['autonomy'], string> = {
  manual: 'var(--autonomy-lane-1)',
  assisted: 'var(--autonomy-lane-2)',
  autonomous: 'var(--autonomy-lane-3)',
}

interface LaneRowProps {
  lane: BoardLane
  stateByJobId: Map<string, AutonomyJobState>
  openJobId: string | null
  onToggle: (jobId: string) => void
  onOpenDrawer: (jobId: string) => void
  locale: 'es' | 'en'
  dimmedIds: Set<string> | null
}

export function LaneRow({ lane, stateByJobId, openJobId, onToggle, onOpenDrawer, locale, dimmedIds }: LaneRowProps) {
  const hasBand = lane.autonomy === 'manual' && lane.alwaysOnJobs.length > 0
  const totalCount = lane.alwaysOnJobs.length + lane.cells.reduce((n, c) => n + c.jobs.length, 0)
  const ink = lane.autonomy === 'autonomous' ? 'inverted' : 'default'
  // The autonomous lane is deliberately dark in both themes (PRP 05,
  // "darkness = machine ownership"), but overriding just --card left every
  // descendant that reads --foreground/--muted/--border-subtle/--card-hover
  // (JobCard, LinkedArtifact, EmptyCell) resolving those against the ACTIVE
  // theme's defaults instead of "readable on a dark card" — in light theme
  // that's near-black text on a near-black card (PRP 28). Scoping the full
  // set here fixes every consumer at once with no changes to their JSX,
  // the same way LaneRail's own `ink` prop already handles the rail column.
  const laneOverride = lane.autonomy === 'autonomous'
    ? {
        '--card': '#232329',
        '--card-hover': '#2a2a32',
        '--card-active': '#303038',
        '--foreground': 'var(--autonomy-lane-3-ink)',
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
        background: LANE_VAR[lane.autonomy],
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
