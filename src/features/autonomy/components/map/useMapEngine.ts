import { useState, useRef, useEffect, useCallback, type RefObject } from 'react'

export type MapState = 'sky' | 'fan'

// Fan layout constants (spec §3 — see FanView.tsx for the layout that
// consumes these). Live here, not in FanView, because dive()'s fit-to-
// container scale needs the outermost ring without importing the view
// component. FAN_SPAN slightly exceeds a half-circle; the guide-arc
// multiples {0.5, 2, 3.6} double as the radii jobs round-robin across.
export const FAN_SPAN_DEG = 182
const FAN_R_BASE = 410
const FAN_R_STEP = 214
export const FAN_RINGS = [0.5, 2, 3.6].map((m) => FAN_R_BASE + FAN_R_STEP * m)
const FAN_NODE_RADIUS = 37 // half of JobNodeMap's 74px node
const FAN_MAX_EXTENT = FAN_RINGS[FAN_RINGS.length - 1] + FAN_NODE_RADIUS

/**
 * `deptCount` (autonomy-family-mode PRP 02) replaces the hardcoded 7 the
 * wheel's rotation math used to assume — the department step angle
 * (W_STEP = 360 / deptCount) and every modulo that wraps a department
 * index now follow the live catalog's department count instead of a
 * business-only constant.
 */
export function useMapEngine(deptCount: number, containerRef?: RefObject<HTMLElement | null>) {
  const W_STEP = 360 / deptCount
  const [mapState, setMapState] = useState<MapState>('sky')
  const [focusedIdx, setFocusedIdx] = useState<number>(0)
  const [renderTick, setRenderTick] = useState(0)

  const physics = useRef({
    wheelA: 0,
    wheelT: 0,
    scaleA: 1,
    scaleT: 1,
    panX: 0,
    panY: 0,
    panTargetX: 0,
    panTargetY: 0,
  })

  // The rAF loop parks itself once every spring has settled instead of
  // ticking at 60fps for the component's whole lifetime regardless of
  // whether anything is moving (F8). frameRef doubles as "is it currently
  // scheduled" — null means parked. wake() is called by every mutator below
  // that sets a new physics target, so the loop resumes on the same frame
  // the interaction happens rather than lagging behind a poll.
  const frameRef = useRef<number | null>(null)

  const tick = useCallback(() => {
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

    // Spring for 2D pan (x, y)
    const dpx = p.panTargetX - p.panX
    const dpy = p.panTargetY - p.panY
    if (Math.abs(dpx) > 0.1 || Math.abs(dpy) > 0.1) {
      p.panX += dpx * 0.18
      p.panY += dpy * 0.18
      changed = true
    } else {
      p.panX = p.panTargetX
      p.panY = p.panTargetY
    }

    if (changed) {
      setRenderTick((v) => v + 1)
      frameRef.current = requestAnimationFrame(tick)
    } else {
      frameRef.current = null
    }
  }, [])

  const wake = useCallback(() => {
    if (frameRef.current === null) {
      frameRef.current = requestAnimationFrame(tick)
    }
  }, [tick])

  useEffect(() => {
    frameRef.current = requestAnimationFrame(tick)
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }
  }, [tick])

  const isDragging = useRef(false)
  const lastPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 })

  // Scale that frames the whole fan (outermost ring + a node's own radius)
  // inside the actual container, instead of hardcoding 1 and hoping the
  // rendered radii happen to fit. Falls back to 1 if the container hasn't
  // laid out yet.
  const computeFitScale = useCallback(() => {
    const rect = containerRef?.current?.getBoundingClientRect()
    if (!rect || rect.width === 0 || rect.height === 0) return 1
    const available = Math.min(rect.width, rect.height) / 2
    return Math.min(1, (available * 0.9) / FAN_MAX_EXTENT)
  }, [containerRef])

  const dive = useCallback((idx: number) => {
    setFocusedIdx(idx)
    setMapState('fan')
    const fitScale = computeFitScale()
    physics.current.scaleT = fitScale
    physics.current.scaleA = fitScale * 0.8 // Start slightly zoomed out and spring to the fit scale
    physics.current.panX = 0
    physics.current.panY = 0
    physics.current.panTargetX = 0
    physics.current.panTargetY = 0
    wake()
  }, [computeFitScale, wake])

  const rise = useCallback(() => {
    setMapState('sky')
    physics.current.scaleT = 1
    physics.current.scaleA = 1
    physics.current.panX = 0
    physics.current.panY = 0
    physics.current.panTargetX = 0
    physics.current.panTargetY = 0
    wake()
  }, [wake])

  const zoomStep = useCallback(
    (dir: number) => {
      const p = physics.current
      if (mapState === 'sky') {
        if (dir > 0) {
          dive(focusedIdx)
        } else {
          p.scaleT = Math.max(0.5, p.scaleT * 0.85)
          wake()
        }
        return
      }

      let newScale = p.scaleT * (dir > 0 ? 1.25 : 0.8)
      newScale = Math.max(0.3, Math.min(newScale, 3.5))
      p.scaleT = newScale
      wake()

      if (newScale <= 0.45 && dir < 0) {
        rise()
      }
    },
    [mapState, dive, rise, focusedIdx, wake]
  )

  const stepWheel = useCallback(
    (d: number) => {
      const p = physics.current
      const nextIdx = (focusedIdx + d + deptCount) % deptCount
      setFocusedIdx(nextIdx)
      p.wheelT = -nextIdx * W_STEP
      p.panX = 0
      p.panY = 0
      p.panTargetX = 0
      p.panTargetY = 0
      wake()
    },
    [focusedIdx, deptCount, W_STEP, wake]
  )

  const resetZoom = useCallback(() => {
    // In fan state, "reset" should return to the fitted view, not an
    // untethered 1x that can overflow the container the same way dive()
    // used to.
    const fitScale = mapState === 'fan' ? computeFitScale() : 1
    physics.current.scaleT = fitScale
    physics.current.scaleA = fitScale
    physics.current.panX = 0
    physics.current.panY = 0
    physics.current.panTargetX = 0
    physics.current.panTargetY = 0
    wake()
  }, [mapState, computeFitScale, wake])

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
      // Dragging horizontally rotates the wheel. wheelT and wheelA move
      // together here (1:1 tracking, no spring lag while actively
      // dragging — the spring only takes over after release, easing into
      // onPointerUp's snap target) which means the spring loop's own
      // "did anything change" check never fires for this specific
      // mutation: target and current are always equal. Force a render
      // directly rather than relying on some other spring happening to be
      // unsettled in the same frame.
      physics.current.wheelT += dx * 0.3
      physics.current.wheelA += dx * 0.3
      setRenderTick((v) => v + 1)
    } else {
      // Dragging in fan view pans the canvas in 2D so user can inspect any child node up close!
      physics.current.panTargetX += dx
      physics.current.panTargetY += dy
      wake()
    }
  }, [mapState, wake])

  const onPointerUp = useCallback(() => {
    if (!isDragging.current) return
    isDragging.current = false
    if (mapState === 'sky') {
      // Snap to nearest department spoke
      const p = physics.current
      const currentRawA = p.wheelA
      const nearestStep = Math.round(currentRawA / W_STEP) * W_STEP
      p.wheelT = nearestStep
      const rawIdx = ((-nearestStep / W_STEP) % deptCount + deptCount) % deptCount
      setFocusedIdx(Math.round(rawIdx) % deptCount)
      wake()
    }
  }, [mapState, deptCount, W_STEP, wake])

  const onWheel = useCallback(
    // Native WheelEvent, not React.WheelEvent — its only caller is
    // MapView's manual `{ passive: false }` listener (React's synthetic
    // onWheel can't opt out of passive mode, which is why that listener
    // exists at all), so the previous `as unknown as React.WheelEvent` cast
    // there was masking a type mismatch rather than resolving one.
    (e: WheelEvent) => {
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

      // Trackpad horizontal swipe (deltaX) rotates the wheel in sky view, 2D pan in fan view
      if (mapState === 'sky' && Math.abs(e.deltaX) > 5) {
        // Same 1:1-tracking shape as onPointerMove's sky-drag branch — see
        // the comment there for why this needs an explicit render trigger.
        p.wheelT -= e.deltaX * 0.3
        p.wheelA -= e.deltaX * 0.3
        setRenderTick((v) => v + 1)
      } else if (mapState === 'fan' && !e.ctrlKey) {
        p.panTargetX -= e.deltaX * 0.8
        p.panTargetY -= e.deltaY * 0.8
      }

      wake()
    },
    [mapState, dive, rise, focusedIdx, wake]
  )

  return {
    mapState,
    focusedIdx,
    wheelA: physics.current.wheelA,
    scaleA: physics.current.scaleA,
    panX: physics.current.panX,
    panY: physics.current.panY,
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
