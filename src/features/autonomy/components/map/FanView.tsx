import { useMemo } from 'react'
import { useTranslations } from 'next-intl'
import { getDepartments, getJobsByDepartment } from '../../data'
import { useAutonomyParams } from '../../hooks/useAutonomyParams'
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
    
    // Group by function (job.group)
    const groups: Record<string, typeof jobs> = {}
    jobs.forEach(j => {
      const g = j.group || 'General'
      if (!groups[g]) groups[g] = []
      groups[g].push(j)
    })

    return { dept, jobs, groups }
  }, [focusedIdx])

  if (!data) return null

  const { dept, jobs, groups } = data

  let currentAngle = -FAN_SPAN / 2
  let globalJobIndex = 0

  return (
    <div 
      className="absolute inset-0 origin-center"
      style={{ transform: `scale(${scaleA})` }}
    >
      {/* Giant Ghosted Wordmark */}
      <div 
        className="pointer-events-none absolute left-1/2 top-[30%] -translate-x-1/2 -translate-y-1/2 select-none text-center font-serif font-bold uppercase leading-none opacity-[0.03]"
        style={{ fontSize: '20vw', whiteSpace: 'nowrap' }}
      >
        {dept.name}
      </div>

      {/* Guide Arcs */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
        <g transform="translate(50%, 50%)">
          {GUIDE_MULTIPLIERS.map((m, i) => {
            const r = R_BASE + R_STEP * m
            return (
              <circle
                key={i}
                cx={0}
                cy={0}
                r={r}
                fill="none"
                stroke="currentColor"
                className="text-border-subtle"
                strokeWidth={1}
                strokeDasharray="4 8"
                opacity={0.3}
              />
            )
          })}
        </g>
      </svg>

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
      {Object.entries(groups).map(([groupName, groupJobs]) => {
        const groupSpan = (groupJobs.length / jobs.length) * FAN_SPAN
        const startAngle = currentAngle
        
        const nodes = groupJobs.map((job, i) => {
          // Spread angle evenly within the group's slice
          const a = startAngle + (i + 0.5) * (groupSpan / groupJobs.length)
          // Distribute across 3 basic rings
          const rIndex = i % 3
          const r = R_BASE + rIndex * R_STEP
          
          const delay = globalJobIndex * 0.02
          globalJobIndex++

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
        })

        // Draw function label at the outer edge of this group's slice
        const labelA = startAngle + groupSpan / 2
        // Use polarToCartesian for label pos, we haven't imported it here but we can inline it or import it.
        // Actually it's easier to inline the transform for the label.
        const labelR = R_BASE + R_STEP * 3.8
        const lx = labelR * Math.sin(labelA)
        const ly = -labelR * Math.cos(labelA)

        currentAngle += groupSpan

        return (
          <div key={groupName}>
            {nodes}
            
            {/* Function Label */}
            <div 
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-center"
              style={{ transform: `translate(${lx}px, ${ly}px)` }}
            >
              <div className="text-[10px] font-bold tracking-[0.2em] text-muted uppercase">
                {groupName}
              </div>
              <div className="text-[9px] text-muted/50">
                {groupJobs.length} JOBS
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
