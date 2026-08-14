'use client'
// Command Deck — grafo force-directed propio (PRP-04). Deliberadamente NO se
// extrajo el motor del Segundo Cerebro: aquel está acoplado a su semántica
// (tipos, tags, multi-selección, colores dark-only) y el PRP autoriza este
// fallback antes que desestabilizar el brain view. Se reutilizan sus patrones
// probados: pre-asentado síncrono de la simulación, loop rAF+timeout, pan/zoom
// anclado al cursor, drag que recalienta la física. Unificar motores queda
// como Future del epic.
import { useEffect, useRef, useState } from 'react'
import {
  forceCenter,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type Simulation,
} from 'd3-force'

export interface DeckGraphNode {
  id: string
  label: string
  /** Hex — igual que TYPE_META del cerebro, los colores de nodo son fijos entre temas. */
  color: string
  r: number
  /** Eje semántico para la leyenda (agent | skill | project | task | hub). */
  kind: string
  /** Anillo punteado (p.ej. agente default). */
  ring?: boolean
  /** Atenuado (p.ej. tareas done). */
  dimmed?: boolean
  /** Líneas del tooltip (ya localizadas). */
  tooltip?: string[]
}

export interface DeckGraphLink {
  source: string
  target: string
  /** true ⇒ flecha + guiones animados (delegación). */
  directed?: boolean
  /** Etiqueta corta en el punto medio del arco (p.ej. conteo de tools) — ya localizada, solo se dibuja cuando el arco está enfocado/con zoom suficiente, igual que las etiquetas de nodo. */
  label?: string
}

interface SimNode extends DeckGraphNode {
  x?: number
  y?: number
  vx?: number
  vy?: number
  fx?: number | null
  fy?: number | null
}

interface SimLink {
  source: SimNode | string
  target: SimNode | string
  directed: boolean
  label?: string
}

interface ForceGraphProps {
  nodes: DeckGraphNode[]
  links: DeckGraphLink[]
  onNodeClick?: (id: string) => void
}

const MIN_ZOOM = 0.15
const MAX_ZOOM = 5

/** Colores dependientes del tema, leídos de los tokens CSS (refrescados por frame-batch). */
function themeColors() {
  const styles = getComputedStyle(document.documentElement)
  return {
    label: styles.getPropertyValue('--foreground').trim() || '#f7f8f8',
    labelDim: styles.getPropertyValue('--muted').trim() || '#a1a1aa',
    halo: styles.getPropertyValue('--background').trim() || '#09090b',
    edge: `rgba(${styles.getPropertyValue('--foreground-rgb').trim() || '247, 248, 248'}, 0.14)`,
    edgeFocus: styles.getPropertyValue('--primary').trim() || '#8B5CF6',
  }
}

export function ForceGraph({ nodes, links, onNodeClick }: ForceGraphProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const simRef = useRef<Simulation<SimNode, SimLink> | null>(null)
  const simNodesRef = useRef<SimNode[]>([])
  const simLinksRef = useRef<SimLink[]>([])
  const transformRef = useRef({ x: 0, y: 0, k: 0.9 })
  const hoverRef = useRef<string | null>(null)
  const rafRef = useRef(0)
  const didFitRef = useRef(false)
  const fitFramesRef = useRef(0)
  const userInteractedRef = useRef(false)
  const liveRef = useRef({ onNodeClick })
  liveRef.current = { onNodeClick }
  // Tooltip como overlay HTML (estado solo cambia al cambiar el nodo hovereado).
  const [tooltip, setTooltip] = useState<{ x: number; y: number; lines: string[] } | null>(null)

  // ── Simulación: se (re)construye al cambiar el dataset ─────────────────────
  useEffect(() => {
    const prev = new Map(simNodesRef.current.map((n) => [n.id, n]))
    const simNodes: SimNode[] = nodes.map((n) => {
      const kept = prev.get(n.id)
      return { ...n, x: kept?.x, y: kept?.y, vx: kept?.vx, vy: kept?.vy }
    })
    const ids = new Set(simNodes.map((n) => n.id))
    const simLinks: SimLink[] = links
      .filter((l) => ids.has(l.source) && ids.has(l.target))
      .map((l) => ({ source: l.source, target: l.target, directed: l.directed ?? false, label: l.label }))

    simNodesRef.current = simNodes
    simLinksRef.current = simLinks

    simRef.current?.stop()
    const sim = forceSimulation<SimNode>(simNodes)
      .force(
        'link',
        forceLink<SimNode, SimLink>(simLinks)
          .id((d) => d.id)
          .distance((l) => (l.directed ? 130 : 75))
          .strength((l) => (l.directed ? 0.2 : 0.4)),
      )
      .force('charge', forceManyBody().strength(-190))
      .force('center', forceCenter(0, 0))
      .force('collide', forceCollide<SimNode>((d) => d.r + 10))
      .force('fx', forceX(0).strength(0.05))
      .force('fy', forceY(0).strength(0.07))
    sim.stop()
    sim.alpha(1)
    sim.tick(300)
    simRef.current = sim
    didFitRef.current = false
    fitFramesRef.current = 0
    userInteractedRef.current = false
    return () => {
      sim.stop()
    }
  }, [nodes, links])

  // ── Render + interacciones ─────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = 0
    let height = 0
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    let colors = themeColors()
    let colorFrames = 0
    let dashOffset = 0

    const syncSize = (): boolean => {
      const rect = canvas.parentElement?.getBoundingClientRect()
      if (!rect || rect.width < 10 || rect.height < 10) return false
      if (Math.abs(rect.width - width) > 1 || Math.abs(rect.height - height) > 1) {
        width = rect.width
        height = rect.height
        canvas.width = Math.round(width * dpr)
        canvas.height = Math.round(height * dpr)
        canvas.style.width = `${width}px`
        canvas.style.height = `${height}px`
      }
      return true
    }
    syncSize()
    const ro = new ResizeObserver(() => {
      if (syncSize() && !userInteractedRef.current) fitView()
    })
    if (canvas.parentElement) ro.observe(canvas.parentElement)

    const toScreen = (wx: number, wy: number) => {
      const t = transformRef.current
      return { x: wx * t.k + t.x + width / 2, y: wy * t.k + t.y + height / 2 }
    }
    const toWorld = (sx: number, sy: number) => {
      const t = transformRef.current
      return { x: (sx - width / 2 - t.x) / t.k, y: (sy - height / 2 - t.y) / t.k }
    }

    const fitView = () => {
      const ns = simNodesRef.current
      if (ns.length === 0) return
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
      for (const n of ns) {
        if (n.x == null || n.y == null) continue
        minX = Math.min(minX, n.x); maxX = Math.max(maxX, n.x)
        minY = Math.min(minY, n.y); maxY = Math.max(maxY, n.y)
      }
      if (!Number.isFinite(minX)) return
      const spanX = Math.max(maxX - minX, 100)
      const spanY = Math.max(maxY - minY, 100)
      const k = Math.max(Math.min((width - 120) / spanX, (height - 120) / spanY, 1.5), MIN_ZOOM)
      transformRef.current = { k, x: (-(minX + maxX) / 2) * k, y: (-(minY + maxY) / 2) * k }
    }

    const neighborSet = (): Set<string> | null => {
      const focus = hoverRef.current
      if (!focus) return null
      const set = new Set<string>([focus])
      for (const l of simLinksRef.current) {
        const s = typeof l.source === 'string' ? l.source : l.source.id
        const t = typeof l.target === 'string' ? l.target : l.target.id
        if (s === focus) set.add(t)
        if (t === focus) set.add(s)
      }
      return set
    }

    const draw = () => {
      if (++colorFrames >= 30) {
        colors = themeColors() // el toggle de tema cambia tokens sin re-montar
        colorFrames = 0
      }
      dashOffset -= 0.35

      if (!didFitRef.current && width > 0) {
        fitFramesRef.current++
        const f = fitFramesRef.current
        if (f === 1 || f === 6 || f === 24) fitView()
        if (f >= 24) didFitRef.current = true
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)
      const t = transformRef.current
      const hood = neighborSet()

      // Aristas
      for (const l of simLinksRef.current) {
        const s = l.source as SimNode
        const g = l.target as SimNode
        if (typeof s === 'string' || typeof g === 'string' || s.x == null || g.x == null) continue
        const p1 = toScreen(s.x!, s.y!)
        const p2 = toScreen(g.x!, g.y!)
        const touchesFocus = hood?.has(s.id) && hood?.has(g.id)
        ctx.beginPath()
        ctx.moveTo(p1.x, p1.y)
        ctx.lineTo(p2.x, p2.y)
        if (l.directed) {
          ctx.setLineDash([5, 4])
          ctx.lineDashOffset = dashOffset
          ctx.strokeStyle = touchesFocus ? colors.edgeFocus : colors.edge
          ctx.lineWidth = touchesFocus ? 1.6 : 1.2
        } else {
          ctx.setLineDash([])
          ctx.strokeStyle = touchesFocus ? colors.edgeFocus : colors.edge
          ctx.lineWidth = touchesFocus ? 1.4 : 1
        }
        ctx.stroke()
        ctx.setLineDash([])
        ctx.lineDashOffset = 0

        // Flecha en el borde del nodo destino
        if (l.directed) {
          const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x)
          const rEdge = Math.max(g.r * t.k, 3) + 4
          const ax = p2.x - Math.cos(angle) * rEdge
          const ay = p2.y - Math.sin(angle) * rEdge
          const size = 6
          ctx.beginPath()
          ctx.moveTo(ax, ay)
          ctx.lineTo(ax - size * Math.cos(angle - 0.45), ay - size * Math.sin(angle - 0.45))
          ctx.lineTo(ax - size * Math.cos(angle + 0.45), ay - size * Math.sin(angle + 0.45))
          ctx.closePath()
          ctx.fillStyle = touchesFocus ? colors.edgeFocus : colors.labelDim
          ctx.fill()
        }

        // Etiqueta en el punto medio — igual gating que las de nodo (foco o
        // zoom suficiente) para no saturar el lienzo con cientos de arcos.
        if (l.label && (touchesFocus || t.k > 1.6)) {
          const mx = (p1.x + p2.x) / 2
          const my = (p1.y + p2.y) / 2
          ctx.font = '500 9.5px Montserrat, system-ui, sans-serif'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.lineWidth = 3
          ctx.strokeStyle = colors.halo
          ctx.strokeText(l.label, mx, my)
          ctx.fillStyle = touchesFocus ? colors.edgeFocus : colors.labelDim
          ctx.fillText(l.label, mx, my)
        }
      }

      // Nodos
      for (const n of simNodesRef.current) {
        if (n.x == null || n.y == null) continue
        const p = toScreen(n.x, n.y)
        if (p.x < -50 || p.y < -50 || p.x > width + 50 || p.y > height + 50) continue
        const r = Math.max(n.r * t.k, 2.5)
        const dim = (hood && !hood.has(n.id)) || n.dimmed
        ctx.globalAlpha = dim ? (n.dimmed && !hood ? 0.45 : 0.18) : 1

        if (hoverRef.current === n.id) {
          ctx.beginPath()
          ctx.arc(p.x, p.y, r + 8, 0, Math.PI * 2)
          ctx.fillStyle = `${n.color}26`
          ctx.fill()
        }
        ctx.beginPath()
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
        ctx.fillStyle = n.color
        ctx.fill()
        if (n.ring) {
          ctx.beginPath()
          ctx.arc(p.x, p.y, r + 3.5, 0, Math.PI * 2)
          ctx.strokeStyle = n.color
          ctx.lineWidth = 1.4
          ctx.setLineDash([3, 3])
          ctx.stroke()
          ctx.setLineDash([])
        }

        const focused = hoverRef.current === n.id || (hood?.has(n.id) ?? false)
        const showLabel = focused || r * 2 > 14 || t.k > 1.6
        if (showLabel) {
          const label = n.label.length > 30 ? `${n.label.slice(0, 28)}…` : n.label
          ctx.font = `${focused ? 600 : 500} 10.5px Montserrat, system-ui, sans-serif`
          ctx.textAlign = 'center'
          ctx.textBaseline = 'top'
          ctx.lineWidth = 3
          ctx.strokeStyle = colors.halo
          ctx.strokeText(label, p.x, p.y + r + 4)
          ctx.fillStyle = focused ? colors.label : colors.labelDim
          ctx.fillText(label, p.x, p.y + r + 4)
        }
        ctx.globalAlpha = 1
      }
    }

    let stopped = false
    let timeoutId = 0
    const step = () => {
      if (stopped) return
      cancelAnimationFrame(rafRef.current)
      window.clearTimeout(timeoutId)
      const hasSize = syncSize()
      const sim = simRef.current
      if (sim && (sim.alpha() > sim.alphaMin() || sim.alphaTarget() > 0)) sim.tick(1)
      if (hasSize) draw()
      rafRef.current = requestAnimationFrame(step)
      timeoutId = window.setTimeout(step, 200)
    }
    step()

    let pointerDown = false
    let dragNode: SimNode | null = null
    let moved = 0
    let lastX = 0
    let lastY = 0

    const evtPos = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect()
      return { x: e.clientX - rect.x, y: e.clientY - rect.y }
    }
    const hitTest = (sx: number, sy: number): SimNode | null => {
      const w = toWorld(sx, sy)
      const t = transformRef.current
      for (let i = simNodesRef.current.length - 1; i >= 0; i--) {
        const n = simNodesRef.current[i]
        if (n.x == null || n.y == null) continue
        const hitR = Math.max(n.r, 6 / t.k)
        const dx = w.x - n.x
        const dy = w.y - n.y
        if (dx * dx + dy * dy <= hitR * hitR) return n
      }
      return null
    }

    const syncTooltip = (hit: SimNode | null, sx: number, sy: number) => {
      if (!hit || !hit.tooltip || hit.tooltip.length === 0) {
        setTooltip((prev) => (prev === null ? prev : null))
        return
      }
      setTooltip({ x: sx, y: sy, lines: [hit.label, ...hit.tooltip] })
    }

    const onPointerDown = (e: PointerEvent) => {
      try { canvas.setPointerCapture(e.pointerId) } catch { /* sintético */ }
      pointerDown = true
      moved = 0
      const p0 = evtPos(e)
      lastX = p0.x
      lastY = p0.y
      dragNode = hitTest(p0.x, p0.y)
      if (dragNode) {
        dragNode.fx = dragNode.x
        dragNode.fy = dragNode.y
        simRef.current?.alphaTarget(0.25)
      }
    }
    const onPointerMove = (e: PointerEvent) => {
      const pm = evtPos(e)
      if (!pointerDown) {
        const hit = hitTest(pm.x, pm.y)
        hoverRef.current = hit?.id ?? null
        canvas.style.cursor = hit ? 'pointer' : 'grab'
        syncTooltip(hit, pm.x, pm.y)
        return
      }
      const dx = pm.x - lastX
      const dy = pm.y - lastY
      moved += Math.abs(dx) + Math.abs(dy)
      lastX = pm.x
      lastY = pm.y
      userInteractedRef.current = true
      setTooltip(null)
      if (dragNode) {
        const w = toWorld(pm.x, pm.y)
        dragNode.fx = w.x
        dragNode.fy = w.y
      } else {
        transformRef.current.x += dx
        transformRef.current.y += dy
      }
    }
    const onPointerUp = (e: PointerEvent) => {
      pointerDown = false
      if (dragNode) {
        simRef.current?.alphaTarget(0)
        dragNode.fx = null
        dragNode.fy = null
      }
      if (moved < 5) {
        const pu = evtPos(e)
        const hit = hitTest(pu.x, pu.y)
        if (hit) liveRef.current.onNodeClick?.(hit.id)
      }
      dragNode = null
    }
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      userInteractedRef.current = true
      const t = transformRef.current
      const factor = Math.exp(-e.deltaY * 0.0022)
      const newK = Math.min(Math.max(t.k * factor, MIN_ZOOM), MAX_ZOOM)
      const pw = evtPos(e)
      const mx = pw.x - width / 2
      const my = pw.y - height / 2
      t.x = mx - ((mx - t.x) / t.k) * newK
      t.y = my - ((my - t.y) / t.k) * newK
      t.k = newK
    }
    const onDblClick = () => fitView()
    const onPointerLeave = () => {
      if (!pointerDown) {
        hoverRef.current = null
        canvas.style.cursor = 'grab'
        setTooltip(null)
      }
    }

    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointermove', onPointerMove)
    canvas.addEventListener('pointerup', onPointerUp)
    canvas.addEventListener('pointerleave', onPointerLeave)
    canvas.addEventListener('wheel', onWheel, { passive: false })
    canvas.addEventListener('dblclick', onDblClick)

    return () => {
      stopped = true
      cancelAnimationFrame(rafRef.current)
      window.clearTimeout(timeoutId)
      ro.disconnect()
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointerleave', onPointerLeave)
      canvas.removeEventListener('wheel', onWheel)
      canvas.removeEventListener('dblclick', onDblClick)
    }
  }, [])

  return (
    <div className="relative h-full w-full">
      <canvas ref={canvasRef} className="block h-full w-full touch-none" />
      {tooltip && (
        <div
          className="deck-graph-tooltip"
          style={{ left: Math.min(tooltip.x + 14, Math.max(0, (canvasRef.current?.clientWidth ?? 300) - 190)), top: tooltip.y + 14 }}
          role="tooltip"
        >
          <div className="font-semibold">{tooltip.lines[0]}</div>
          {tooltip.lines.slice(1).map((line, i) => (
            <div key={i} className="text-muted">{line}</div>
          ))}
        </div>
      )}
    </div>
  )
}
