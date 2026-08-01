import { useMemo } from 'react'
import { useTranslations } from 'next-intl'
import { getDepartments, getJobsByDepartment } from '../../data'
import { useAutonomyParams } from '../../hooks/useAutonomyParams'
import { polarToCartesian } from './useMapEngine'
import { JobNodeMap } from './JobNodeMap'

interface FanViewProps {
  focusedIdx: number
  scaleA: number
  onRise?: () => void
}

const FAN_SPAN = 182 * (Math.PI / 180)
const R_BASE = 410
const R_STEP = 214
const GUIDE_MULTIPLIERS = [0.5, 2, 3.6]

export function FanView({ focusedIdx, scaleA, onRise }: FanViewProps) {
  const t = useTranslations('autonomy')
  const { job: selectedJobId, setParams } = useAutonomyParams()
  
  const data = useMemo(() => {
    const depts = getDepartments('es')
    const dept = depts[focusedIdx % depts.length]
    if (!dept) return null

    // In fan view we show all jobs, not just staged
    const jobs = getJobsByDepartment(dept.id, 'es')
    
    // Group jobs by their 'group' string (e.g. 'Targeting', 'Outreach', etc.)
    const groups: Record<string, typeof jobs> = {}
    jobs.forEach((j) => {
      const g = j.group || 'General'
      if (!groups[g]) groups[g] = []
      groups[g].push(j)
    })

    return { dept, jobs, groups }
  }, [focusedIdx])

  // Pre-calculate positions & connector lines for all jobs in fan
  const layout = useMemo(() => {
    if (!data) return { jobItems: [], groupLabels: [] }

    let currA = -FAN_SPAN / 2
    let globalIdx = 0
    const jobItems: Array<{ job: (typeof data.jobs)[0]; r: number; a: number; x: number; y: number; delay: number }> = []
    const groupLabels: Array<{ groupName: string; lx: number; ly: number; groupSpan: number }> = []

    Object.entries(data.groups).forEach(([groupName, groupJobs]) => {
      const groupSpan = (groupJobs.length / data.jobs.length) * FAN_SPAN
      const startAngle = currA

      groupJobs.forEach((job, i) => {
        const a = startAngle + (i + 0.5) * (groupSpan / groupJobs.length)
        // Distribute jobs across staggered rings to prevent 74px node overlaps
        const numRings = Math.min(4, Math.ceil(groupJobs.length / 2)) || 1
        const ring = i % numRings
        const ringTier = Math.floor(i / numRings)
        const r = R_BASE + ring * R_STEP + ringTier * 65

        const [x, y] = polarToCartesian(r, a)
        const delay = globalIdx * 0.02
        globalIdx++

        jobItems.push({ job, r, a, x, y, delay })
      })

      const labelA = startAngle + groupSpan / 2
      const labelR = R_BASE + R_STEP * 3.8
      const [lx, ly] = polarToCartesian(labelR, labelA)
      groupLabels.push({ groupName, lx, ly, groupSpan })

      currA += groupSpan
    })

    return { jobItems, groupLabels }
  }, [data])

  if (!data) return null

  const { dept } = data

  return (
    <div 
      className="absolute inset-0 origin-center"
      style={{ transform: `scale(${scaleA})` }}
    >
      {/* Giant Ghosted Wordmark */}
      <div 
        className="pointer-events-none absolute left-1/2 top-[30%] -translate-x-1/2 -translate-y-1/2 select-none text-center font-serif font-bold uppercase leading-none opacity-[0.05]"
        style={{ fontSize: '20vw', whiteSpace: 'nowrap' }}
      >
        {dept.name}
      </div>

      {/* Guide Arcs & Radial Spoke Lines to every Job Node (Centered at 50% 50%) */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0">
        <svg className="overflow-visible">
          <g>
            {/* Radial Spoke Connector Lines from Root (0,0) */}
            {layout.jobItems.map(({ job, x, y }) => (
              <line
                key={`spoke-${job.id}`}
                x1={0}
                y1={0}
                x2={x}
                y2={y}
                stroke={dept.color}
                strokeWidth={1.5}
                strokeOpacity={0.35}
              />
            ))}

            {/* Guide Concentric Arcs */}
            {GUIDE_MULTIPLIERS.map((m, i) => {
              const r = R_BASE + R_STEP * m
              return (
                <circle
                  key={i}
                  cx={0}
                  cy={0}
                  r={r}
                  fill="none"
                  stroke="var(--foreground)"
                  strokeOpacity={0.25}
                  strokeWidth={1.5}
                  strokeDasharray="4 8"
                />
              )
            })}
          </g>
        </svg>
      </div>

      {/* Root Node */}
      <div 
        onClick={(e) => {
          e.stopPropagation()
          onRise?.()
        }}
        className="pointer-events-auto absolute left-1/2 top-1/2 z-20 -ml-[40px] -mt-[40px] flex h-[80px] w-[80px] cursor-pointer items-center justify-center rounded-full border-[3px] border-background shadow-2xl transition-transform duration-200 hover:scale-110"
        style={{ backgroundColor: dept.color }}
        title="Click para volver a Vista General / Return to Sky View"
      >
        <span className="font-serif text-sm font-bold text-background uppercase">{t('root')}</span>
      </div>

      {/* Job Nodes */}
      {layout.jobItems.map(({ job, r, a, delay }) => {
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
            onSelect={(id) => setParams({ job: id })}
            departmentColor={dept.color}
          />
        )
      })}

      {/* Function Group Outer Labels */}
      {layout.groupLabels.map(({ groupName, lx, ly }) => (
        <div
          key={groupName}
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 select-none text-center font-mono text-[10px] font-semibold tracking-widest text-muted uppercase opacity-75"
          style={{
            transform: `translate(calc(-50% + ${lx}px), calc(-50% + ${ly}px))`,
          }}
        >
          {groupName}
        </div>
      ))}
    </div>
  )
}
