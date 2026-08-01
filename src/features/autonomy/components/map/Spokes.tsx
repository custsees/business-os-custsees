import { useMediaQuery } from '@/shared/hooks/useMediaQuery'
import { polarToCartesian } from './useMapEngine'

interface SpokesProps {
  wheelA: number
}

const N = 7
const W_STEP = 360 / N
const R_ORBIT_1 = 310 // R_ROOT
const R_ORBIT_2 = 470 // D

export function Spokes({ wheelA }: SpokesProps) {
  // SVG spans 1600x1600, centered at 0,0
  const size = 1600
  const center = size / 2

  // The spec requires disabling particles when width < 700px (LOWFX)
  const isLowFx = useMediaQuery('(max-width: 700px)')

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
        <circle cx={0} cy={0} r={40} fill="var(--copper)" opacity={0.1} />
        <circle cx={0} cy={0} r={10} fill="var(--copper)" opacity={0.8} />

        {/* Orbit Rings */}
        <circle cx={0} cy={0} r={R_ORBIT_1} fill="none" stroke="var(--foreground)" strokeOpacity={0.25} strokeWidth={1.5} strokeDasharray="4 4" />
        <circle cx={0} cy={0} r={R_ORBIT_2} fill="none" stroke="var(--foreground)" strokeOpacity={0.2} strokeWidth={1.5} strokeDasharray="2 6" />

        {/* Radial Spokes */}
        {Array.from({ length: N }).map((_, i) => {
          const deg = i * W_STEP
          const a = (deg * Math.PI) / 180
          // Spoke goes from center (offset slightly) to beyond R_ORBIT_2
          const [x1, y1] = polarToCartesian(40, a)
          const [x2, y2] = polarToCartesian(R_ORBIT_2 + 100, a)
          const pathId = `spoke-${i}`

          return (
            <g key={i}>
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="var(--foreground)"
                strokeOpacity={0.25}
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
                  <circle r={2} fill="var(--copper)" opacity={0.8}>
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
  </div>
  )
}
