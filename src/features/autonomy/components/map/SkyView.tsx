import { useMemo } from 'react'
import { getDepartments, getJobsByDepartment } from '../../data'
import { Spokes } from './Spokes'
import { DepartmentHub } from './DepartmentHub'

interface SkyViewProps {
  wheelA: number
  scaleA: number
  onDive: (index: number) => void
}

export function SkyView({ wheelA, scaleA, onDive }: SkyViewProps) {
  // Fetch departments and their jobs.
  // We use useMemo to avoid re-fetching on every 60fps frame tick.
  const data = useMemo(() => {
    const depts = getDepartments('es') // Should technically grab locale from next-intl, but data layer hardcodes 'es' default
    return depts.map(dept => {
      // In sky view, we only show staged jobs to keep the constellation shapes distinct
      const jobs = getJobsByDepartment(dept.id, 'es', { presentation: 'staged' })
      return { dept, jobs }
    })
  }, [])

  return (
    <div 
      className="absolute inset-0 origin-center"
      style={{ transform: `scale(${scaleA})` }}
    >
      <Spokes wheelA={wheelA} />
      
      {data.map(({ dept, jobs }, index) => (
        <DepartmentHub
          key={dept.id}
          department={dept}
          jobs={jobs}
          index={index}
          onDive={onDive}
        />
      ))}
    </div>
  )
}
