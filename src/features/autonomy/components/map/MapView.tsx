import { useTranslations } from 'next-intl'
import { useMapEngine } from './useMapEngine'
import { SkyView } from './SkyView'

export function MapView() {
  const t = useTranslations('autonomy')
  const engine = useMapEngine()

  return (
    <div 
      className="relative flex h-full min-h-[500px] w-full cursor-grab items-center justify-center overflow-hidden rounded-xl border border-border-subtle bg-background"
      onWheel={engine.onWheel}
    >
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
          <div className="absolute inset-0 flex items-center justify-center text-center text-sm text-muted">
            <p>Fan View (PRP 03 pending)</p>
          </div>
        )}
      </div>
      
      {engine.mapState === 'sky' && (
        <div className="pointer-events-none absolute bottom-4 text-center text-xs text-muted z-50">
          {t('empty.map')}
        </div>
      )}
    </div>
  )
}
