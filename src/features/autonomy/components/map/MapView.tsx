import { useEffect, useRef } from 'react'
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
  const containerRef = useRef<HTMLDivElement>(null)

  const drawerJob = selectedJobId ? getJob(selectedJobId, locale) : null
  const departments = getDepartments(locale)
  const drawerDept = drawerJob ? departments.find(d => d.id === drawerJob.department) : null

  // Attach non-passive wheel listener so browser page scrolling is prevented
  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const handleNativeWheel = (e: WheelEvent) => {
      e.preventDefault()
      engine.onWheel(e as unknown as React.WheelEvent)
    }

    el.addEventListener('wheel', handleNativeWheel, { passive: false })
    return () => el.removeEventListener('wheel', handleNativeWheel)
  }, [engine])

  // Dim the map when the drawer is open
  const isDimmed = !!drawerJob

  return (
    <div className="relative flex h-full min-h-[500px] w-full items-center justify-center overflow-hidden rounded-xl border border-border-subtle bg-background select-none">
      
      {/* Map Interactive Area */}
      <div 
        ref={containerRef}
        className={`absolute inset-0 cursor-grab active:cursor-grabbing overflow-hidden transition-opacity duration-300 ${isDimmed ? 'opacity-30 grayscale saturate-0' : 'opacity-100'}`}
        {...engine.pointerHandlers}
      >
        <Ambience />
        
        {/* Debug Overlay Badge */}
        <div className="pointer-events-none absolute top-3 left-3 z-30 flex flex-col gap-0.5 rounded-lg border border-border-subtle bg-background/80 px-2.5 py-1.5 text-[10px] font-mono text-muted backdrop-blur-md shadow-sm">
          <p><span className="text-foreground font-semibold">State:</span> {engine.mapState}</p>
          <p><span className="text-foreground font-semibold">Scale:</span> {engine.scaleA.toFixed(2)}</p>
          <p><span className="text-foreground font-semibold">Angle:</span> {engine.wheelA.toFixed(0)}°</p>
        </div>

        {/* Top-Left Back Button (when in fan view) */}
        {engine.mapState === 'fan' && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              engine.rise()
            }}
            className="pointer-events-auto absolute top-3 right-3 z-40 flex items-center gap-1.5 rounded-lg border border-border-subtle bg-background/90 px-3 py-1.5 text-xs font-medium text-foreground backdrop-blur-md shadow-md transition-all hover:bg-muted/20 hover:scale-105 active:scale-95"
          >
            <span>←</span>
            <span>Volver a Vista General</span>
          </button>
        )}

        {/* Wheel Side Chevrons (when in sky view) */}
        {engine.mapState === 'sky' && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                engine.stepWheel(-1)
              }}
              className="pointer-events-auto absolute left-3 top-1/2 z-40 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-border-subtle bg-background/80 text-foreground backdrop-blur-md shadow-md transition-all hover:bg-muted/20 hover:scale-110 active:scale-90"
              title="Anterior departamento"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                engine.stepWheel(1)
              }}
              className="pointer-events-auto absolute right-3 top-1/2 z-40 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-border-subtle bg-background/80 text-foreground backdrop-blur-md shadow-md transition-all hover:bg-muted/20 hover:scale-110 active:scale-90"
              title="Siguiente departamento"
            >
              ›
            </button>
          </>
        )}

        {/* Map Viewports */}
        <div className="absolute inset-0 z-0 overflow-hidden">
          {engine.mapState === 'sky' && (
            <SkyView wheelA={engine.wheelA} scaleA={engine.scaleA} onDive={engine.dive} />
          )}
          
          {engine.mapState === 'fan' && (
            <FanView
              focusedIdx={engine.focusedIdx}
              scaleA={engine.scaleA}
              panX={engine.panX}
              panY={engine.panY}
              onRise={engine.rise}
            />
          )}
        </div>

        {/* Bottom Bar: Instructions & Zoom Controls */}
        <div className="pointer-events-none absolute bottom-3 inset-x-3 z-40 flex items-center justify-between">
          <div className="rounded-lg border border-border-subtle bg-background/80 px-3 py-1.5 text-[11px] text-muted backdrop-blur-md">
            {engine.mapState === 'sky'
              ? 'Haz clic en un departamento o arrastra para rotar la rueda'
              : 'Haz clic en un job para ver sus detalles o en el centro para volver'}
          </div>

          {/* Zoom Controls */}
          <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-border-subtle bg-background/90 p-1 backdrop-blur-md shadow-md">
            <button
              type="button"
              onClick={() => engine.zoomStep(1)}
              className="grid h-7 w-7 place-items-center rounded text-xs font-bold text-foreground transition-colors hover:bg-muted/30"
              title="Zoom In / Dive"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => engine.zoomStep(-1)}
              className="grid h-7 w-7 place-items-center rounded text-xs font-bold text-foreground transition-colors hover:bg-muted/30"
              title="Zoom Out / Rise"
            >
              −
            </button>
            <button
              type="button"
              onClick={engine.resetZoom}
              className="px-2 py-1 rounded text-[10px] font-mono text-muted transition-colors hover:bg-muted/30 hover:text-foreground"
              title="Restablecer vista"
            >
              Reset
            </button>
          </div>
        </div>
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
