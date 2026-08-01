import { useTranslations } from 'next-intl'
import { useMapEngine } from './useMapEngine'

export function MapView() {
  const t = useTranslations('autonomy')
  const engine = useMapEngine()

  return (
    <div 
      className="relative flex h-full min-h-[500px] w-full cursor-grab items-center justify-center overflow-hidden rounded-xl border border-dashed border-border-subtle bg-background"
      onWheel={engine.onWheel}
    >
      <div className="pointer-events-none absolute top-4 left-4 flex flex-col gap-1 text-xs font-mono text-muted">
        <p>State: {engine.mapState}</p>
        <p>Scale (Target): {engine.scaleA.toFixed(3)}</p>
        <p>Wheel Angle: {engine.wheelA.toFixed(1)}°</p>
        <p>Focused Idx: {engine.focusedIdx}</p>
      </div>

      <div className="text-center text-sm text-muted">
        <p>This is the Map View (PRP 01 placeholder)</p>
        <p className="mt-2 text-xs">{t('empty.map')}</p>
      </div>
    </div>
  )
}
