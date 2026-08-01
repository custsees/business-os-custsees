import type { Department, Job } from '../../data'
import { getMapNodeTheme } from './map-theme'
import { polarToCartesian } from './useMapEngine'

interface DepartmentHubProps {
  department: Department
  jobs: Job[]
  index: number
  onDive: (index: number) => void
}

const W_STEP = 360 / 7
const R_ROOT = 310
const D = 470
const SPAN = 140 * (Math.PI / 180)

export function DepartmentHub({ department, jobs, index, onDive }: DepartmentHubProps) {
  // Constellation base angle (points outward from center)
  const deg = index * W_STEP
  const a = (deg * Math.PI) / 180

  const [hx, hy] = polarToCartesian(R_ROOT, a)
  const [lx, ly] = polarToCartesian(D, a)

  const handleSelect = (e: React.MouseEvent) => {
    e.stopPropagation()
    onDive(index)
  }

  return (
    <>
      <div
        className="absolute left-1/2 top-1/2"
        style={{
          transform: `translate(calc(-50% + ${hx}px), calc(-50% + ${hy}px)) rotate(${deg}deg)`,
        }}
      >
        {/* Hub Node (Clickable to dive) */}
        <div 
          onClick={handleSelect}
          className="pointer-events-auto absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full border-2 border-background transition-transform duration-200 hover:scale-150 group"
          style={{
            width: 24,
            height: 24,
            backgroundColor: department.color,
            boxShadow: `0 0 16px ${department.color}`,
          }}
          title={`${department.name} (Click para desplegar / Click to dive)`}
        />

        {/* Miniature jobs (branches) */}
        {jobs.map((job, i) => {
          // Angle relative to the hub's upward axis
          const jobA = jobs.length > 1 ? -SPAN / 2 + (i / (jobs.length - 1)) * SPAN : 0
          // Distance from hub - pseudo-random scatter based on index
          const rJob = 50 + (i % 4) * 12
          const [jx, jy] = polarToCartesian(rJob, jobA)
          
          const theme = getMapNodeTheme(job.autonomy)
          return (
            <div 
              key={job.id}
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-background"
              style={{
                width: 6,
                height: 6,
                transform: `translate(${jx}px, ${jy}px)`,
                backgroundColor: theme.fill,
                opacity: theme.opacity,
              }}
            />
          )
        })}
      </div>

      {/* Label (unrotated, stays horizontal, clickable) */}
      <div
        onClick={handleSelect}
        className="pointer-events-auto absolute left-1/2 top-1/2 z-20 w-48 -translate-x-1/2 -translate-y-1/2 cursor-pointer text-center transition-transform duration-200 hover:scale-105"
        style={{
          transform: `translate(calc(-50% + ${lx}px), calc(-50% + ${ly}px))`,
        }}
        title={`${department.name} (Click para desplegar)`}
      >
        <div className="font-serif text-sm font-semibold tracking-wider text-foreground uppercase drop-shadow-md hover:text-copper transition-colors">
          {department.name}
        </div>
        {department.sub && (
          <div className="mt-1 text-[10px] tracking-widest text-muted uppercase drop-shadow-sm">
            {department.sub}
          </div>
        )}
      </div>
    </>
  )
}
