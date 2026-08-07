import { useState, useRef } from 'react'
import { useTranslations } from 'next-intl'
import type { Department, Job } from '../../data'
import { getMapNodeTheme } from './map-theme'
import { polarToCartesian } from './useMapEngine'

interface DepartmentHubProps {
  department: Department
  jobs: Job[]
  index: number
  /** Live department count (autonomy-family-mode PRP 02) — replaces the
   * hardcoded 7 the hub's angular step used to assume. */
  deptCount: number
  wheelA: number
  onDive: (index: number) => void
  onSelectJob?: (jobId: string) => void
  /** True for exactly one hub — the "read the map" tour's dive anchor
   * (guided-tour epic, PRP 05). Same duplicate-id hazard JobCard's
   * isTourAnchor (PRP 03) exists to avoid. */
  isTourAnchor?: boolean
}

const R_ROOT = 310
const D = 410
const SPAN = 110 * (Math.PI / 180)

export function DepartmentHub({ department, jobs, index, deptCount, wheelA, onDive, onSelectJob, isTourAnchor }: DepartmentHubProps) {
  const tMap = useTranslations('autonomy.map')
  const W_STEP = 360 / deptCount

  const [labelOffset, setLabelOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 })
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
    initialOffsetRef.current = { ...labelOffset }
  }

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDraggingRef.current) return
    e.stopPropagation()
    const dx = e.clientX - startPosRef.current.x
    const dy = e.clientY - startPosRef.current.y
    if (Math.hypot(dx, dy) > 4) {
      hasMovedRef.current = true
    }
    setLabelOffset({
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
      onDive(index)
    }
  }

  // World angle: the wheel's current rotation plus this hub's fixed slot.
  // Reading wheelA here is the fix for F4 — previously this was `index *
  // W_STEP` with no wheelA term, so the wheel's rotation only ever reached
  // the Spokes SVG, never the hubs, and they'd desync on the first drag.
  const deg = wheelA + index * W_STEP
  const a = (deg * Math.PI) / 180

  const [hx, hy] = polarToCartesian(R_ROOT, a)
  const [lx, ly] = polarToCartesian(D, a)

  const handleSelect = (e: React.MouseEvent) => {
    e.stopPropagation()
    onDive(index)
  }

  return (
    <>
      {/* Global connector line from Hub center to Department label */}
      <svg className="pointer-events-none absolute left-1/2 top-1/2 overflow-visible">
        <line
          x1={hx}
          y1={hy}
          x2={lx + labelOffset.x}
          y2={ly + labelOffset.y}
          stroke={department.color}
          strokeWidth={1.5}
          strokeDasharray="3 4"
          strokeOpacity={0.4}
        />
      </svg>

      <div
        className="absolute left-1/2 top-1/2"
        style={{
          transform: `translate(calc(-50% + ${hx}px), calc(-50% + ${hy}px)) rotate(${deg + 180}deg)`,
        }}
      >
        {/* SVG Connector lines from hub center to miniature job nodes */}
        <svg className="pointer-events-none absolute left-0 top-0 overflow-visible">
          {jobs.map((job, i) => {
            const jobA = jobs.length > 1 ? -SPAN / 2 + (i / (jobs.length - 1)) * SPAN : 0
            const rJob = 48 + (i % 3) * 14
            const [jx, jy] = polarToCartesian(rJob, jobA)
            return (
              <line
                key={`line-${job.id}`}
                x1={0}
                y1={0}
                x2={jx}
                y2={jy}
                stroke={department.color}
                strokeWidth={1.5}
                strokeOpacity={0.5}
              />
            )
          })}
        </svg>

        {/* Hub Node (Clickable to dive). Literal data-tour anchor (guided-
            tour epic PRP 05) — anchors.test.ts scans src/ for the plain
            string `data-tour="map.department-hub"`; a computed/spread
            attribute would silently stop being verified, so this branches
            rather than taking a dynamic prop on one shared div. */}
        {isTourAnchor ? (
          <div
            data-tour="map.department-hub"
            onClick={handleSelect}
            className="pointer-events-auto absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full border-2 border-background transition-transform duration-200 hover:scale-150 group"
            style={{
              width: 26,
              height: 26,
              backgroundColor: department.color,
              boxShadow: `0 0 16px ${department.color}`,
            }}
            title={tMap('diveHint', { name: department.name })}
          />
        ) : (
          <div
            onClick={handleSelect}
            className="pointer-events-auto absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full border-2 border-background transition-transform duration-200 hover:scale-150 group"
            style={{
              width: 26,
              height: 26,
              backgroundColor: department.color,
              boxShadow: `0 0 16px ${department.color}`,
            }}
            title={tMap('diveHint', { name: department.name })}
          />
        )}

        {/* Miniature jobs (branches pointing inward in Zone 2) */}
        {jobs.map((job, i) => {
          const jobA = jobs.length > 1 ? -SPAN / 2 + (i / (jobs.length - 1)) * SPAN : 0
          const rJob = 48 + (i % 3) * 14
          const [jx, jy] = polarToCartesian(rJob, jobA)
          
          const theme = getMapNodeTheme(job.autonomy)
          const blueprintName = job.blueprint_name ?? tMap('noBlueprint')

          return (
            <div 
              key={job.id}
              onClick={(e) => {
                e.stopPropagation()
                onSelectJob?.(job.id)
              }}
              className="pointer-events-auto absolute left-1/2 top-1/2 rounded-full border border-background z-15 cursor-pointer transition-transform duration-200 hover:scale-175 hover:z-30"
              style={{
                width: 9,
                height: 9,
                // Centering folded into this transform rather than left as a
                // separate -translate-x/y-1/2 className: an inline `style`
                // transform silently overrides any class-based transform, so
                // the two can never compose — the previous version's dots
                // sat 4.5px off the end of their own connector lines.
                transform: `translate(calc(${jx}px - 50%), calc(${jy}px - 50%))`,
                backgroundColor: theme.fill,
                opacity: theme.opacity,
                boxShadow: `0 0 8px ${department.color}`,
              }}
              title={`${job.group} → ${job.name} (${blueprintName})`}
            />
          )
        })}
      </div>

      {/* Department Title Label (Clean Zone 4, unrotated, zero overlap, draggable) */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={(e) => {
          e.stopPropagation()
          setLabelOffset({ x: 0, y: 0 })
        }}
        className="pointer-events-auto absolute left-1/2 top-1/2 z-20 max-w-[150px] cursor-grab active:cursor-grabbing text-center transition-transform duration-200 hover:scale-105"
        style={{
          transform: `translate(calc(-50% + ${lx + labelOffset.x}px), calc(-50% + ${ly + labelOffset.y}px))`,
        }}
        title={tMap('dragHint', { name: department.name })}
      >
        <div 
          className="rounded-lg border border-border-subtle bg-background/85 px-2.5 py-1 font-serif text-xs font-bold tracking-wider uppercase backdrop-blur-md shadow-md hover:border-gold transition-colors"
          style={{ color: department.color }}
        >
          {department.name}
        </div>
        {department.sub && (
          <div className="mt-1 text-[9px] font-mono tracking-tight text-muted uppercase drop-shadow-sm px-1">
            {department.sub}
          </div>
        )}
      </div>
    </>
  )
}
