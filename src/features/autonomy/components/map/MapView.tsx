import { useEffect, useRef } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { useCatalog } from '../../data/CatalogProvider'
import { useMapEngine } from './useMapEngine'
import { SkyView } from './SkyView'
import { FanView } from './FanView'
import { Ambience } from './Ambience'
import { useAutonomyParams } from '../../hooks/useAutonomyParams'
import { useAutonomyState } from '../../hooks/useAutonomyState'
import { JobDrawer } from '../board/JobDrawer'
import { useProjects } from '@/features/projects/hooks/useProjects'
import { useToast } from '@/shared/components/toast'

export function MapView() {
  const t = useTranslations('autonomy')
  const tMap = useTranslations('autonomy.map')
  const locale = useLocale() === 'en' ? 'en' : 'es'
  const catalog = useCatalog()
  const toast = useToast()
  const departments = catalog.getDepartments(locale)

  const containerRef = useRef<HTMLDivElement>(null)
  const engine = useMapEngine(departments.length, containerRef)
  const { job: selectedJobId, setParams } = useAutonomyParams()
  const { stateByJobId, canEdit, setStatus, setNotes, setLink, clearLink, build } = useAutonomyState()
  // One instance per view — JobDrawer takes it as a prop rather than opening a
  // second realtime channel of its own (autonomy-task-loop-closure Decision 5).
  const { projects } = useProjects()

  const drawerJob = selectedJobId ? catalog.getJob(selectedJobId, locale) : null
  const drawerDept = drawerJob ? departments.find(d => d.id === drawerJob.department) : null

  // Attach non-passive wheel listener so browser page scrolling is
  // prevented (React's synthetic onWheel prop can't opt out of passive
  // mode, hence the manual listener). Depends on engine.onWheel specifically
  // — a useCallback with its own stable deps — not the whole `engine`
  // object: that object is a fresh literal every render, and the physics
  // loop re-renders on every animating frame, so depending on `engine`
  // detached and reattached this listener ~60x/sec during any motion.
  // preventDefault lives in onWheel itself now (it already checks
  // e.cancelable), so it isn't called twice.
  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    el.addEventListener('wheel', engine.onWheel, { passive: false })
    return () => el.removeEventListener('wheel', engine.onWheel)
  }, [engine.onWheel])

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

        {/* Top-Left Back Button (when in fan view) */}
        {engine.mapState === 'fan' && (
          <button
            type="button"
            data-tour="map.rise"
            onClick={(e) => {
              e.stopPropagation()
              engine.rise()
            }}
            className="pointer-events-auto absolute top-3 right-3 z-40 flex items-center gap-1.5 rounded-lg border border-border-subtle bg-background/90 px-3 py-1.5 text-xs font-medium text-foreground backdrop-blur-md shadow-md transition-all hover:bg-muted/20 hover:scale-105 active:scale-95"
          >
            <span>←</span>
            <span>{tMap('backToOverview')}</span>
          </button>
        )}

        {/* Wheel Side Chevrons (Anterior / Siguiente departamento) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            engine.stepWheel(-1)
          }}
          className="pointer-events-auto absolute left-3 top-1/2 z-40 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-border-subtle bg-background/80 text-foreground backdrop-blur-md shadow-md transition-all hover:bg-muted/20 hover:scale-110 active:scale-90"
          title={tMap('prevDepartment')}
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
          title={tMap('nextDepartment')}
        >
          ›
        </button>

        {/* Map Viewports */}
        <div className="absolute inset-0 z-0 overflow-hidden">
          {engine.mapState === 'sky' && (
            <SkyView
              wheelA={engine.wheelA}
              scaleA={engine.scaleA}
              onDive={engine.dive}
            />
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
            {engine.mapState === 'sky' ? tMap('hintSky') : tMap('hintFan')}
          </div>

          {/* Zoom Controls */}
          <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-border-subtle bg-background/90 p-1 backdrop-blur-md shadow-md">
            <button
              type="button"
              onClick={() => engine.zoomStep(1)}
              className="grid h-7 w-7 place-items-center rounded text-xs font-bold text-foreground transition-colors hover:bg-muted/30"
              title={tMap('zoomIn')}
            >
              +
            </button>
            <button
              type="button"
              onClick={() => engine.zoomStep(-1)}
              className="grid h-7 w-7 place-items-center rounded text-xs font-bold text-foreground transition-colors hover:bg-muted/30"
              title={tMap('zoomOut')}
            >
              −
            </button>
            <button
              type="button"
              onClick={engine.resetZoom}
              className="px-2 py-1 rounded text-[10px] font-mono text-muted transition-colors hover:bg-muted/30 hover:text-foreground"
              title={tMap('resetView')}
            >
              {tMap('resetLabel')}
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
            onBuild={async (opts) => {
              await build(drawerJob.id, opts)
            }}
            projects={projects}
          />
        </div>
      )}
    </div>
  )
}
