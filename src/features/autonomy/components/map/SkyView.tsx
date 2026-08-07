import { useMemo } from 'react'
import { useLocale } from 'next-intl'
import { useCatalog } from '../../data/CatalogProvider'
import { Spokes } from './Spokes'
import { DepartmentHub } from './DepartmentHub'
import { useAutonomyParams } from '../../hooks/useAutonomyParams'

interface SkyViewProps {
  wheelA: number
  scaleA: number
  onDive: (index: number) => void
}

export function SkyView({ wheelA, scaleA, onDive }: SkyViewProps) {
  const { setParams } = useAutonomyParams()
  const rawLocale = useLocale()
  const locale = rawLocale === 'en' ? 'en' : 'es'
  const catalog = useCatalog()

  // Fetch departments and their jobs.
  const data = useMemo(() => {
    const depts = catalog.getDepartments(locale)
    return depts.map(dept => {
      const jobs = catalog.getJobsByDepartment(dept.id, locale, { presentation: 'staged' })
      return { dept, jobs }
    })
  }, [catalog, locale])

  // The centre (0,0) is fixed — the wheel spins the hubs around it via
  // wheelA (F4). No camera pan: `stepWheel` already sets wheelT so the
  // focused hub lands at angle 0, so there's nothing left to compensate for.
  // No CSS transition on scale either — scaleA is already spring-eased every
  // frame by useMapEngine's rAF loop; layering a CSS transition on top of an
  // already-animating value fights it rather than smoothing it.
  return (
    <div
      data-tour="map.sky"
      className="absolute inset-0 origin-center"
      style={{ transform: `scale(${scaleA})` }}
    >
      <Spokes wheelA={wheelA} deptCount={data.length} />

      {data.map(({ dept, jobs }, index) => (
        <DepartmentHub
          key={dept.id}
          department={dept}
          jobs={jobs}
          index={index}
          deptCount={data.length}
          wheelA={wheelA}
          onDive={onDive}
          onSelectJob={(jobId) => setParams({ job: jobId })}
          isTourAnchor={index === 0}
        />
      ))}
    </div>
  )
}
