import { useTranslations } from 'next-intl'
import { useMediaQuery } from '@/shared/hooks/useMediaQuery'
import { useCatalog } from '../../data/CatalogProvider'
import { polarToCartesian } from './useMapEngine'

interface SpokesProps {
  wheelA: number
  /** Live department count (autonomy-family-mode PRP 02) — the webbing
   * geometry follows this rather than a hardcoded 7. It happens to draw a
   * heptagram at 7 departments; that shape isn't load-bearing at any other
   * count, the connect-every-2nd-hub webbing pattern below works for any N. */
  deptCount: number
}

const R_ORBITS = [40, 160, 310, 470, 560]

export function Spokes({ wheelA, deptCount }: SpokesProps) {
  const tMap = useTranslations('autonomy.map')
  const catalog = useCatalog()
  // SVG spans 1600x1600, centered at 0,0
  const size = 1600
  const center = size / 2
  const W_STEP = 360 / deptCount

  // The spec requires disabling particles when width < 700px (LOWFX)
  const isLowFx = useMediaQuery('(max-width: 700px)')

  // Pre-calculate primary hub positions for the fractal webbing
  const hubPositions = Array.from({ length: deptCount }).map((_, i) => {
    const deg = i * W_STEP
    const a = (deg * Math.PI) / 180
    return polarToCartesian(310, a)
  })

  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0">
      <svg
        className="overflow-visible"
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        style={{
          transform: `translate(-50%, -50%) rotate(${wheelA}deg)`,
        }}
      >
        <g transform={`translate(${center}, ${center})`}>
        {/* Core glow / anchor */}
        <circle cx={0} cy={0} r={40} fill="var(--gold)" opacity={0.12} />
        <circle cx={0} cy={0} r={10} fill="var(--gold)" opacity={0.9} />

        {/* Concentric Fractal Orbit Rings */}
        {R_ORBITS.map((r, idx) => (
          <circle
            key={idx}
            cx={0}
            cy={0}
            r={r}
            fill="none"
            stroke="var(--foreground)"
            strokeOpacity={idx === 2 ? 0.28 : 0.15}
            strokeWidth={idx === 2 ? 1.5 : 1}
            strokeDasharray={idx % 2 === 0 ? "4 6" : "2 8"}
          />
        ))}

        {/* Fractal Inter-Hub Webbing (Connecting Hubs to form fractal mandala) */}
        {hubPositions.map(([x1, y1], i) => {
          const [x2, y2] = hubPositions[(i + 1) % deptCount]
          const [x3, y3] = hubPositions[(i + 2) % deptCount]
          return (
            <g key={`web-${i}`}>
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="var(--foreground)"
                strokeOpacity={0.12}
                strokeWidth={1}
                strokeDasharray="2 4"
              />
              <line
                x1={x1}
                y1={y1}
                x2={x3}
                y2={y3}
                stroke="var(--foreground)"
                strokeOpacity={0.08}
                strokeWidth={1}
                strokeDasharray="1 6"
              />
            </g>
          )
        })}

        {/* Primary Radial Spokes */}
        {Array.from({ length: deptCount }).map((_, i) => {
          const deg = i * W_STEP
          const a = (deg * Math.PI) / 180
          const [x1, y1] = polarToCartesian(40, a)
          const [x2, y2] = polarToCartesian(660, a)
          const pathId = `spoke-${i}`

          return (
            <g key={i}>
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="var(--foreground)"
                strokeOpacity={0.22}
                strokeWidth={1.5}
              />
              {!isLowFx && (
                <>
                  {/* Invisible path for animateMotion */}
                  <path
                    id={pathId}
                    d={`M ${x1} ${y1} L ${x2} ${y2}`}
                    fill="none"
                    stroke="none"
                  />
                  <circle r={2} fill="var(--gold)" opacity={0.8}>
                    <animateMotion
                      dur={`${3 + (i % 3)}s`}
                      repeatCount="indefinite"
                      begin={`${(i % 5) * 0.5}s`}
                    >
                      <mpath href={`#${pathId}`} />
                    </animateMotion>
                  </circle>
                </>
              )}
            </g>
          )
        })}
      </g>
    </svg>

    {/* Knowledge Base / Artificial Brain — node zero. No single catalog job
        maps to this concept (see PRP 02 §4), so it's a static labelled
        anchor rather than a fake link into JobDrawer. Wording depends on the
        active catalog's mode (autonomy-family-mode PRP 02) — the family
        wording points at the Artificial Brain, the household equivalent of
        this "everything builds on this" anchor. The SVG glow above is
        purely visual; this HTML overlay is what makes it hoverable and
        readable, the same split every other map node uses (SVG for lines,
        HTML for the interactive/labelled surface). */}
    <div
      className="pointer-events-auto absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 cursor-default rounded-full"
      style={{ width: 80, height: 80 }}
      title={tMap(`knowledgeBase.${catalog.mode}.hint`)}
      role="img"
      aria-label={tMap(`knowledgeBase.${catalog.mode}.label`)}
    />
    <div className="pointer-events-none absolute left-1/2 top-[56px] z-20 -translate-x-1/2 select-none whitespace-nowrap text-center">
      <span className="font-mono text-[9px] font-semibold uppercase tracking-widest text-muted">
        {tMap(`knowledgeBase.${catalog.mode}.label`)}
      </span>
    </div>
  </div>
  )
}
