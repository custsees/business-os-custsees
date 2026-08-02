import { useMemo } from 'react'
import { useLocale } from 'next-intl'
import { getDepartments, getJobsByDepartment } from '../../data'
import { Spokes } from './Spokes'
import { DepartmentHub } from './DepartmentHub'
import { polarToCartesian } from './useMapEngine'
import { useAutonomyParams } from '../../hooks/useAutonomyParams'

interface SkyViewProps {
  focusedIdx: number
  wheelA: number
  scaleA: number
  onDive: (index: number) => void
}

const R_ROOT = 310
const W_STEP = 360 / 7

export function SkyView({ focusedIdx, wheelA, scaleA, onDive }: SkyViewProps) {
  const { setParams } = useAutonomyParams()
  const rawLocale = useLocale()
  const locale = rawLocale === 'en' ? 'en' : 'es'

  // Fetch departments and their jobs.
  const data = useMemo(() => {
    const depts = getDepartments(locale)
    return depts.map(dept => {
      const jobs = getJobsByDepartment(dept.id, locale, { presentation: 'staged' })
      return { dept, jobs }
    })
  }, [locale])

  // Translate the constellation wheel so the focused department hub sits directly on the center back dot (0, 0)
  const focusedAngle = ((focusedIdx * W_STEP) * Math.PI) / 180
  const [focusX, focusY] = polarToCartesian(R_ROOT, focusedAngle)

  return (
    <div 
      className="absolute inset-0 origin-center transition-transform duration-500 ease-out"
      style={{ transform: `translate(${-focusX}px, ${-focusY}px) scale(${scaleA})` }}
    >
      <Spokes wheelA={wheelA} />
      
      {data.map(({ dept, jobs }, index) => (
        <DepartmentHub
          key={dept.id}
          department={dept}
          jobs={jobs}
          index={index}
          onDive={onDive}
          onSelectJob={(jobId) => setParams({ job: jobId })}
        />
      ))}
    </div>
  )
}
