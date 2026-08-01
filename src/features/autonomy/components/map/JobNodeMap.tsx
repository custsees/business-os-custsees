import { getJobIcon } from '../../lib/icon-registry'
import type { Job } from '../../data'
import { getMapNodeTheme } from './map-theme'
import { polarToCartesian } from './useMapEngine'

interface JobNodeMapProps {
  job: Job
  r: number
  a: number
  delay: number
}

export function JobNodeMap({ job, r, a, delay }: JobNodeMapProps) {
  const Icon = getJobIcon(job.icon)
  const theme = getMapNodeTheme(job.autonomy)
  const [x, y] = polarToCartesian(r, a)

  return (
    <div
      className="absolute left-1/2 top-1/2 -ml-[37px] -mt-[37px] grid h-[74px] w-[74px] cursor-pointer place-items-center rounded-full transition-all duration-300 animate-in fade-in zoom-in"
      style={{
        transform: `translate(${x}px, ${y}px)`,
        backgroundColor: theme.fill,
        boxShadow: theme.shadow,
        border: `${theme.strokeWidth} solid ${theme.stroke}`,
        opacity: theme.opacity,
        animationDelay: `${delay}s`,
        animationFillMode: 'both',
      }}
      title={job.name}
    >
      <Icon 
        className="size-6 transition-colors" 
        style={{ color: theme.iconColor }}
        strokeWidth={1.5}
      />
    </div>
  )
}
