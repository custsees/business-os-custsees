import { useTranslations, useLocale } from 'next-intl'
import { getJob, getDepartments } from '../../data'
import { useMapEngine } from './useMapEngine'
import { SkyView } from './SkyView'
import { FanView } from './FanView'
import { Ambience } from './Ambience'
import { useAutonomyParams } from '../../hooks/useAutonomyParams'
import { useAutonomyState } from '../../hooks/useAutonomyState'
import { JobDrawer } from '../board/JobDrawer'
import { useToast } from '@/shared/components/toast'

export function MapView() {
  const t = useTranslations('autonomy')
  const locale = useLocale() === 'en' ? 'en' : 'es'
  const toast = useToast()
  
  const engine = useMapEngine()
  const { job: selectedJobId, setParams } = useAutonomyParams()
  const { stateByJobId, canEdit, setStatus, setNotes, setLink, clearLink } = useAutonomyState()

  const drawerJob = selectedJobId ? getJob(selectedJobId, locale) : null
  const departments = getDepartments(locale)
  const drawerDept = drawerJob ? departments.find(d => d.id === drawerJob.department) : null

  // Dim the map when the drawer is open
  const isDimmed = !!drawerJob

  return (
    <div className="relative flex h-full min-h-[500px] w-full items-center justify-center overflow-hidden rounded-xl border border-border-subtle bg-background">
      
      {/* Map Interactive Area */}
      <div 
        className={`absolute inset-0 cursor-grab overflow-hidden transition-opacity duration-300 ${isDimmed ? 'opacity-30 grayscale saturate-0' : 'opacity-100'}`}
        onWheel={engine.onWheel}
      >
        <Ambience />
        
        <div className="pointer-events-none absolute top-4 left-4 z-50 flex flex-col gap-1 text-xs font-mono text-muted">
          <p>State: {engine.mapState}</p>
          <p>Scale (Target): {engine.scaleA.toFixed(3)}</p>
          <p>Wheel Angle: {engine.wheelA.toFixed(1)}°</p>
          <p>Focused Idx: {engine.focusedIdx}</p>
        </div>

        <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
          {engine.mapState === 'sky' && (
            <SkyView wheelA={engine.wheelA} scaleA={engine.scaleA} />
          )}
          
          {engine.mapState === 'fan' && (
            <FanView focusedIdx={engine.focusedIdx} scaleA={engine.scaleA} />
          )}
        </div>
        
        {engine.mapState === 'sky' && (
          <div className="pointer-events-none absolute bottom-4 w-full text-center text-xs text-muted z-50">
            {t('empty.map')}
          </div>
        )}
      </div>

      {/* Drawer overlayed on the map */}
      {drawerJob && drawerDept && (
        <div className="absolute inset-y-0 left-0 z-50 w-full md:w-96">
          <JobDrawer
            job={drawerJob}
            department={drawerDept}
            state={stateByJobId.get(drawerJob.id)}
            canEdit={canEdit}
            onClose={() => setParams({ job: null })}
            onSetStatus={async (status) => {
              await setStatus(drawerJob.id, status)
              toast.success(t('board.toast.saved'))
            }}
            onSetNotes={async (notes) => {
              await setNotes(drawerJob.id, notes)
              toast.success(t('board.toast.saved'))
            }}
            onSetLink={async (link) => {
              await setLink(drawerJob.id, link)
              toast.success(t('board.toast.saved'))
            }}
            onClearLink={async () => {
              await clearLink(drawerJob.id)
              toast.success(t('common.toast.deleted'))
            }}
          />
        </div>
      )}
    </div>
  )
}
