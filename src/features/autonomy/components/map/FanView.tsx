import { useMemo, useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { useCatalog } from '../../data/CatalogProvider'
import { useAutonomyParams } from '../../hooks/useAutonomyParams'
import { polarToCartesian, FAN_SPAN_DEG, FAN_RINGS } from './useMapEngine'
import { JobNodeMap } from './JobNodeMap'

interface FanViewProps {
  focusedIdx: number
  scaleA: number
  panX?: number
  panY?: number
  onRise?: () => void
}

// Slightly over a half-circle (spec §3) — see PRP 02 §2 for why this isn't
// 360° like the previous version, and why it's now affordable: dive()
// computes a fit-to-container scale instead of assuming the raw radii below
// happen to fit at 1x.
const FAN_SPAN = FAN_SPAN_DEG * (Math.PI / 180)
const R_GROUP = 165 // Level 1: function-group hub ring
// Job rings round-robin across FAN_RINGS (imported — shared with
// useMapEngine's fit-to-container calc so the two can't drift apart).
// Verified against the catalog's densest function group (marketing >
// Creation, 10 staged jobs): worst-case adjacent-node spacing on the
// innermost ring is ~137px, comfortably clear of a 74px node.

export function FanView({ focusedIdx, scaleA, panX = 0, panY = 0, onRise }: FanViewProps) {
  const tMap = useTranslations('autonomy.map')
  const rawLocale = useLocale()
  const locale = rawLocale === 'en' ? 'en' : 'es'
  const catalog = useCatalog()
  const { job: selectedJobId, setParams } = useAutonomyParams()
  const [jobOffsets, setJobOffsets] = useState<Record<string, { x: number; y: number }>>({})

  const data = useMemo(() => {
    const depts = catalog.getDepartments(locale)
    const dept = depts[focusedIdx % depts.length]
    if (!dept) return null

    // Staged only, matching SkyView (F6) — always-on jobs carry empty
    // ladder/how_to_run/replaces by catalog invariant, so there's no ladder
    // for them to climb on a surface built around autonomy progression.
    // Diving into a department used to show more nodes than its
    // constellation had dots for; now the count matches both states.
    const jobs = catalog.getJobsByDepartment(dept.id, locale, { presentation: 'staged' })
    
    // Group jobs by their 'group' string (e.g. 'Targeting', 'Outreach', etc.)
    const groups: Record<string, typeof jobs> = {}
    jobs.forEach((j) => {
      const g = j.group || 'General'
      if (!groups[g]) groups[g] = []
      groups[g].push(j)
    })

    return { dept, jobs, groups }
  }, [catalog, focusedIdx, locale])

  // Pre-calculate recursive 3-level fractal tree positions & connector lines
  const layout = useMemo(() => {
    if (!data) return { jobItems: [], groupItems: [], lines: [] }

    let currA = -Math.PI / 2 // Start at top (12 o'clock)
    let globalIdx = 0

    const jobItems: Array<{ job: (typeof data.jobs)[0]; r: number; a: number; x: number; y: number; delay: number }> = []
    const groupItems: Array<{ groupName: string; gx: number; gy: number; labelA: number; jobCount: number }> = []
    const lines: Array<{ x1: number; y1: number; x2: number; y2: number; width: number; opacity: number; dashed?: boolean }> = []

    const groupEntries = Object.entries(data.groups)
    const numGroups = groupEntries.length

    groupEntries.forEach(([groupName, groupJobs], groupIdx) => {
      const groupSpan = (groupJobs.length / data.jobs.length) * FAN_SPAN
      const labelA = currA + groupSpan / 2

      // Level 1: Function Group Hub Position
      const [gx, gy] = polarToCartesian(R_GROUP, labelA)
      groupItems.push({ groupName, gx, gy, labelA, jobCount: groupJobs.length })

      // Primary Trunk Line: Root (0,0) -> Group Hub (gx, gy)
      lines.push({ x1: 0, y1: 0, x2: gx, y2: gy, width: 2, opacity: 0.5 })

      // Inter-Group Webbing Line (Connecting adjacent Group Hubs)
      if (numGroups > 1 && groupIdx < numGroups - 1) {
        const nextGroupSpan = (groupEntries[groupIdx + 1][1].length / data.jobs.length) * FAN_SPAN
        const nextLabelA = currA + groupSpan + nextGroupSpan / 2
        const [ngx, ngy] = polarToCartesian(R_GROUP, nextLabelA)
        lines.push({ x1: gx, y1: gy, x2: ngx, y2: ngy, width: 1, opacity: 0.25, dashed: true })
      }

      // Level 2: Job Nodes branching out from Group Hub (gx, gy)
      groupJobs.forEach((job, i) => {
        // Spread angle within group slice
        const a = currA + (i + 0.5) * (groupSpan / groupJobs.length)
        // Round-robin across the 3 job rings — adjacent job indices land on
        // different rings, so same-ring neighbours are 3 angular slots apart.
        const r = FAN_RINGS[i % FAN_RINGS.length]

        const [jx, jy] = polarToCartesian(r, a)
        const offset = jobOffsets[job.id] || { x: 0, y: 0 }
        const targetX = jx + offset.x
        const targetY = jy + offset.y

        const delay = globalIdx * 0.025
        globalIdx++

        jobItems.push({ job, r, a, x: jx, y: jy, delay })

        // Secondary Branch Line: Group Hub (gx, gy) -> Job Node (targetX, targetY)
        lines.push({ x1: gx, y1: gy, x2: targetX, y2: targetY, width: 1.5, opacity: 0.35 })
      })

      currA += groupSpan
    })

    return { jobItems, groupItems, lines }
  }, [data, jobOffsets])

  if (!data) return null

  const { dept } = data

  return (
    <div
      data-tour="map.fan"
      className="absolute inset-0 origin-center"
      style={{ transform: `translate(${panX}px, ${panY}px) scale(${scaleA})` }}
    >
      {/* Giant Ghosted Wordmark */}
      <div 
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 select-none text-center font-serif font-bold uppercase leading-none opacity-[0.04]"
        style={{ fontSize: '18vw', whiteSpace: 'nowrap' }}
      >
        {dept.name}
      </div>

      {/* Fractal Spoke & Branching Network (Centered at 50% 50%) */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0">
        <svg className="overflow-visible">
          <g>
            {/* Concentric Fractal Orbit Guide Arcs — R_GROUP then the 3 job rings */}
            {[R_GROUP, ...FAN_RINGS].map((r, i) => (
              <circle
                key={i}
                cx={0}
                cy={0}
                r={r}
                fill="none"
                stroke="var(--foreground)"
                strokeOpacity={0.15}
                strokeWidth={1}
                strokeDasharray={i === 0 ? "2 4" : "4 6"}
              />
            ))}

            {/* Recursive Fractal Branch Lines (Trunks, Secondary Branches, Webbing) */}
            {layout.lines.map((line, idx) => (
              <line
                key={`line-${idx}`}
                x1={line.x1}
                y1={line.y1}
                x2={line.x2}
                y2={line.y2}
                stroke={dept.color}
                strokeWidth={line.width}
                strokeOpacity={line.opacity}
                strokeDasharray={line.dashed ? "3 3" : undefined}
              />
            ))}
          </g>
        </svg>
      </div>

      {/* Department Central Core Node */}
      <div 
        onClick={(e) => {
          e.stopPropagation()
          onRise?.()
        }}
        className="pointer-events-auto absolute left-1/2 top-1/2 z-20 -ml-[50px] -mt-[50px] flex h-[100px] w-[100px] cursor-pointer flex-col items-center justify-center rounded-full border-[3px] border-background p-2 shadow-2xl transition-all duration-200 hover:scale-110 active:scale-95"
        style={{ backgroundColor: dept.color }}
        title={tMap('backToSkyHint', { name: dept.name })}
      >
        <span
          className="w-full text-center font-serif font-bold uppercase leading-tight text-background tracking-tight overflow-hidden text-ellipsis px-0.5"
          style={{ fontSize: dept.name.length > 12 ? '9.5px' : dept.name.length > 8 ? '11px' : '12px' }}
        >
          {dept.name}
        </span>
        <span className="mt-1 text-[8px] font-mono font-medium text-background/80 uppercase tracking-tighter">
          {tMap('backLabel')}
        </span>
      </div>

      {/* Job Nodes */}
      {layout.jobItems.map(({ job, r, a, delay }, index) => {
        const isSelected = selectedJobId === job.id
        const isFaded = selectedJobId !== null && selectedJobId !== job.id

        return (
          <JobNodeMap
            key={job.id}
            job={job}
            r={r}
            a={a}
            delay={delay}
            isSelected={isSelected}
            isFaded={isFaded}
            scaleA={scaleA}
            dragOffset={jobOffsets[job.id]}
            onSelect={(id) => setParams({ job: id })}
            // F11: this used to discard the blueprintId and land on an
            // unfiltered catalog. job cleared explicitly -- setParams
            // merges onto the existing query, and ?job= would otherwise
            // linger into the blueprints view.
            onSelectBlueprint={(blueprintId) => setParams({ view: 'blueprints', blueprint: blueprintId, job: null })}
            onDragOffsetChange={(offset) => setJobOffsets((prev: Record<string, { x: number; y: number }>) => ({ ...prev, [job.id]: offset }))}
            departmentColor={dept.color}
            isTourAnchor={index === 0}
          />
        )
      })}

      {/* Level 1: Function Group Hub Junctions & Labels */}
      {layout.groupItems.map(({ groupName, gx, gy }) => (
        <div key={groupName}>
          {/* Level 1 Group Hub Circle */}
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 z-15 -ml-3 -mt-3 flex h-6 w-6 items-center justify-center rounded-full border border-background shadow-md backdrop-blur-md"
            style={{
              transform: `translate(${gx}px, ${gy}px)`,
              backgroundColor: `color-mix(in srgb, ${dept.color} 30%, var(--card))`,
            }}
          >
            <div
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: dept.color }}
            />
          </div>

          {/* Group Name Label Badge */}
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 z-15 select-none rounded-full border border-border-subtle bg-background/80 px-2 py-0.5 text-center font-mono text-[9px] font-semibold tracking-widest text-muted uppercase backdrop-blur-md shadow-sm"
            style={{
              transform: `translate(calc(-50% + ${gx}px), calc(-50% + ${gy + 18}px))`,
            }}
          >
            {groupName}
          </div>
        </div>
      ))}
    </div>
  )
}
