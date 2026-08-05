import { useRef } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { getJobIcon } from '../../lib/icon-registry'
import type { Job } from '../../data'
import { useCatalog } from '../../data/CatalogProvider'
import { getMapNodeTheme } from './map-theme'
import { polarToCartesian } from './useMapEngine'

interface JobNodeMapProps {
  job: Job
  r: number
  a: number
  delay: number
  isSelected: boolean
  isFaded: boolean
  scaleA?: number
  dragOffset?: { x: number; y: number }
  onSelect: (jobId: string) => void
  onSelectSkill?: (skillId: string) => void
  onDragOffsetChange?: (offset: { x: number; y: number }) => void
  departmentColor: string
}

export function JobNodeMap({
  job,
  r,
  a,
  delay,
  isSelected,
  isFaded,
  scaleA = 1,
  dragOffset,
  onSelect,
  onSelectSkill,
  onDragOffsetChange,
  departmentColor,
}: JobNodeMapProps) {
  const rawLocale = useLocale()
  const locale = rawLocale === 'en' ? 'en' : 'es'
  const tMap = useTranslations('autonomy.map')
  const catalog = useCatalog()
  const Icon = getJobIcon(job.icon)
  const theme = getMapNodeTheme(job.autonomy)
  const [baseX, baseY] = polarToCartesian(r, a)

  const posX = baseX + (dragOffset?.x || 0)
  const posY = baseY + (dragOffset?.y || 0)

  const isDraggingRef = useRef(false)
  const hasMovedRef = useRef(false)
  const startPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 })
  const initialOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 })

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== undefined && e.button !== 0) return
    e.stopPropagation()
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // ignore
    }
    isDraggingRef.current = true
    hasMovedRef.current = false
    startPosRef.current = { x: e.clientX, y: e.clientY }
    initialOffsetRef.current = dragOffset ? { ...dragOffset } : { x: 0, y: 0 }
  }

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDraggingRef.current) return
    e.stopPropagation()
    const dx = (e.clientX - startPosRef.current.x) / scaleA
    const dy = (e.clientY - startPosRef.current.y) / scaleA
    if (Math.hypot(dx, dy) > 4) {
      hasMovedRef.current = true
    }
    onDragOffsetChange?.({
      x: initialOffsetRef.current.x + dx,
      y: initialOffsetRef.current.y + dy,
    })
  }

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!isDraggingRef.current) return
    e.stopPropagation()
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      // ignore
    }
    isDraggingRef.current = false
    if (!hasMovedRef.current) {
      onSelect(job.id)
    }
  }

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    onDragOffsetChange?.({ x: 0, y: 0 })
  }

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDoubleClick={handleDoubleClick}
      className={`group autonomy-map-nodepop absolute left-1/2 top-1/2 -ml-[37px] -mt-[37px] grid h-[74px] w-[74px] cursor-grab active:cursor-grabbing place-items-center rounded-full bg-background transition-all duration-300 ${
        isFaded ? 'opacity-30 grayscale saturate-0' : ''
      }`}
      style={{
        transform: `translate(${posX}px, ${posY}px) ${isSelected ? 'scale(1.1)' : 'scale(1)'}`,
        backgroundColor: theme.fill,
        boxShadow: isSelected
          ? `0 0 0 4px var(--background), 0 0 0 6px ${departmentColor}, 0 10px 40px rgba(0,0,0,0.5)`
          : theme.shadow,
        border: `${theme.strokeWidth} solid ${theme.stroke}`,
        opacity: theme.opacity,
        animationDelay: `${delay}s`,
        zIndex: isSelected ? 50 : 10,
      }}
      title={tMap('openJobHint', { name: job.name })}
    >
      <Icon 
        className="size-6 transition-colors" 
        style={{ color: theme.iconColor }}
        strokeWidth={1.5}
      />

      {/* Function Group Badge when selected */}
      {isSelected && job.group && (
        <div className="absolute -top-[28px] pointer-events-none whitespace-nowrap rounded-full border border-gold/30 bg-background/90 px-2 py-0.5 font-mono text-[9px] font-semibold text-gold uppercase tracking-wider shadow-sm z-30">
          {job.group}
        </div>
      )}

      {/* Job Name Label — hover/selection only (spec §5: the reference only
          shows this on `.node.selected`; with 137+ jobs on screen at once
          and each label 176px wide against a 74px node, always-on labels
          from neighbouring rings would overlap regardless of node spacing). */}
      <div className={`absolute top-[80px] w-44 text-center pointer-events-none transition-all duration-200 ${
        isSelected
          ? 'opacity-100 text-xs font-bold text-gold drop-shadow-lg scale-110 z-30'
          : 'opacity-0 group-hover:opacity-100 text-[10px] font-semibold text-foreground/80 drop-shadow-sm'
      }`}>
        {job.name}
      </div>

      {/* Skill Branches */}
      {isSelected && job.skills && job.skills.length > 0 && (
        <div className="pointer-events-auto absolute left-1/2 top-1/2 h-0 w-0">
          {job.skills.map((skillId, idx) => {
            const skillObj = catalog.getSkill(skillId, locale)
            const skillName = skillObj ? skillObj.name : skillId

            // Sprout skills in an arc above the node
            const total = job.skills.length
            const sproutA = total > 1 ? (-90 + (idx / (total - 1)) * 180) * (Math.PI / 180) : -Math.PI / 2
            const [sx, sy] = polarToCartesian(65, sproutA)
            return (
              <div key={skillId} className="absolute left-0 top-0">
                {/* Branch line */}
                <svg className="pointer-events-none absolute left-0 top-0 overflow-visible">
                  <line x1={0} y1={0} x2={sx} y2={sy} stroke={departmentColor} strokeWidth={2} strokeOpacity={0.8} />
                </svg>
                {/* Skill dot */}
                <div 
                  onClick={(e) => {
                    e.stopPropagation()
                    onSelectSkill?.(skillId)
                  }}
                  className="group/skill absolute flex items-center cursor-pointer rounded-full border border-background shadow-md transition-transform hover:scale-125 z-30"
                  style={{
                    width: 12,
                    height: 12,
                    backgroundColor: departmentColor,
                    transform: `translate(calc(${sx}px - 6px), calc(${sy}px - 6px))`,
                  }}
                  title={tMap('skillTooltip', { name: skillName, id: skillId })}
                />
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
