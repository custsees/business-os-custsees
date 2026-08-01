import type { Department, Job } from '../../data'
import { getMapNodeTheme } from './map-theme'
import { polarToCartesian } from './useMapEngine'

interface DepartmentHubProps {
  department: Department
  jobs: Job[]
  index: number
}

const W_STEP = 360 / 7
const R_ROOT = 310
const D = 470
const SPAN = 140 * (Math.PI / 180)

export function DepartmentHub({ department, jobs, index }: DepartmentHubProps) {
  // Constellation base angle (points outward from center)
  const deg = index * W_STEP
  const a = (deg * Math.PI) / 180

  const [hx, hy] = polarToCartesian(R_ROOT, a)
  const [lx, ly] = polarToCartesian(D, a)

  return (
    <>
      <div
        className="absolute left-1/2 top-1/2"
        style={{
          transform: `translate(calc(-50% + ${hx}px), calc(-50% + ${hy}px)) rotate(${deg}deg)`,
        }}
      >
        {/* Hub Node */}
        <div 
          className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background"
          style={{
            width: 20,
            height: 20,
            backgroundColor: department.color,
            boxShadow: `0 0 10px ${department.color}`,
          }}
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

      {/* Label (unrotated, stays horizontal) */}
      <div
        className="absolute left-1/2 top-1/2 w-48 -translate-x-1/2 -translate-y-1/2 text-center"
        style={{
          transform: `translate(calc(-50% + ${lx}px), calc(-50% + ${ly}px))`,
        }}
      >
        <div className="font-serif text-sm font-semibold tracking-wider text-foreground uppercase drop-shadow-md">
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
