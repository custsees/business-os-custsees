import { useState, useRef, useEffect, useCallback } from 'react'

export type MapState = 'sky' | 'fan'

const W_STEP = 360 / 7

export function useMapEngine() {
  const [mapState, setMapState] = useState<MapState>('sky')
  const [focusedIdx, setFocusedIdx] = useState<number>(0)
  const [renderTick, setRenderTick] = useState(0)

  const physics = useRef({
    wheelA: 0,
    wheelT: 0,
    scaleA: 1,
    scaleT: 1,
  })

  useEffect(() => {
    let frame: number
    const loop = () => {
      let changed = false
      const p = physics.current

      // Spring for wheel rotation
      const dw = p.wheelT - p.wheelA
      if (Math.abs(dw) > 0.05) {
        p.wheelA += dw * 0.12
        changed = true
      } else {
        p.wheelA = p.wheelT
      }

      // Spring for scale
      const ds = p.scaleT - p.scaleA
      if (Math.abs(ds) > 0.005) {
        p.scaleA += ds * 0.15
        changed = true
      } else {
        p.scaleA = p.scaleT
      }

      if (changed) {
        setRenderTick((v) => v + 1)
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [])

  const isDragging = useRef(false)
  const lastPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 })

  const dive = useCallback((idx: number) => {
    setFocusedIdx(idx)
    setMapState('fan')
    physics.current.scaleT = 1
    physics.current.scaleA = 0.8 // Start slightly zoomed out and spring to 1
  }, [])

  const rise = useCallback(() => {
    setMapState('sky')
    physics.current.scaleT = 1
    physics.current.scaleA = 1
  }, [])

  const zoomStep = useCallback(
    (dir: number) => {
      const p = physics.current
      if (mapState === 'sky') {
        if (dir > 0) {
          dive(focusedIdx)
        } else {
          p.scaleT = Math.max(0.5, p.scaleT * 0.85)
        }
        return
      }

      let newScale = p.scaleT * (dir > 0 ? 1.25 : 0.8)
      newScale = Math.max(0.3, Math.min(newScale, 3.5))
      p.scaleT = newScale

      if (newScale <= 0.45 && dir < 0) {
        rise()
      }
    },
    [mapState, dive, rise, focusedIdx]
  )

  const stepWheel = useCallback(
    (d: number) => {
      if (mapState !== 'sky') return
      const p = physics.current
      const nextIdx = (focusedIdx + d + 7) % 7
      setFocusedIdx(nextIdx)
      p.wheelT = p.wheelT - d * W_STEP
    },
    [mapState, focusedIdx]
  )

  const resetZoom = useCallback(() => {
    physics.current.scaleT = 1
    physics.current.scaleA = 1
  }, [])

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    // Only primary button or touch
    if (e.button !== undefined && e.button !== 0) return
    isDragging.current = true
    lastPos.current = { x: e.clientX, y: e.clientY }
  }, [])

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (!isDragging.current) return
    const dx = e.clientX - lastPos.current.x
    const dy = e.clientY - lastPos.current.y
    lastPos.current = { x: e.clientX, y: e.clientY }

    if (mapState === 'sky') {
      // Dragging horizontally rotates the wheel
      physics.current.wheelT += dx * 0.3
      physics.current.wheelA += dx * 0.3
    } else {
      // Dragging vertically or horizontally in fan adjusts scale / zoom or slight rotation
      const scaleDelta = dy * -0.003
      let newScale = physics.current.scaleT + scaleDelta
      newScale = Math.max(0.3, Math.min(newScale, 3.5))
      physics.current.scaleT = newScale
      physics.current.scaleA = newScale
    }
  }, [mapState])

  const onPointerUp = useCallback(() => {
    if (!isDragging.current) return
    isDragging.current = false
    if (mapState === 'sky') {
      // Snap to nearest department spoke
      const p = physics.current
      const currentRawA = p.wheelA
      const nearestStep = Math.round(currentRawA / W_STEP) * W_STEP
      p.wheelT = nearestStep
      const rawIdx = ((-nearestStep / W_STEP) % 7 + 7) % 7
      setFocusedIdx(Math.round(rawIdx) % 7)
    }
  }, [mapState])

  const onWheel = useCallback(
    (e: React.WheelEvent) => {
      // Prevent default page scroll if event is cancellable
      if (e.cancelable) {
        e.preventDefault()
      }

      const p = physics.current

      // Handle trackpad pinch / mouse scroll wheel zoom
      // Negative deltaY is zooming IN (scrolling up), positive is zooming OUT
      const zoomFactor = Math.exp(-e.deltaY * 0.002)
      let nextScale = p.scaleT * zoomFactor

      if (mapState === 'sky') {
        nextScale = Math.max(0.5, Math.min(nextScale, 2.5))
        p.scaleT = nextScale

        // Auto-dive when zooming in significantly in sky view
        if (nextScale >= 1.45) {
          dive(focusedIdx)
        }
      } else {
        nextScale = Math.max(0.3, Math.min(nextScale, 3.5))
        p.scaleT = nextScale

        // Auto-rise to sky view when zooming out in fan view
        if (nextScale <= 0.45) {
          rise()
        }
      }

      // Trackpad horizontal swipe (deltaX) rotates the wheel in sky view
      if (mapState === 'sky' && Math.abs(e.deltaX) > 5) {
        p.wheelT -= e.deltaX * 0.3
        p.wheelA -= e.deltaX * 0.3
      }
    },
    [mapState, dive, rise, focusedIdx]
  )

  return {
    mapState,
    focusedIdx,
    wheelA: physics.current.wheelA,
    scaleA: physics.current.scaleA,
    onWheel,
    pointerHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: onPointerUp,
    },
    dive,
    rise,
    stepWheel,
    zoomStep,
    resetZoom,
    renderTick,
  }
}

/**
 * Polar to Cartesian coordinate converter.
 * 0 degrees is straight UP.
 */
export const polarToCartesian = (r: number, a: number) => {
  return [r * Math.sin(a), -r * Math.cos(a)]
}
