'use client'

import { cloneElement, createContext, useContext, useEffect, useMemo, useState, type ReactElement } from 'react'
import { useTranslations } from 'next-intl'
import {
  ResponsiveGridLayout,
  useContainerWidth,
  getBreakpointFromWidth,
  type Layout as RglLayout,
  type ResponsiveLayouts,
} from 'react-grid-layout'
import { absoluteStrategy } from 'react-grid-layout/core'
import 'react-grid-layout/css/styles.css'
import type { MissionControlSkinId } from '../skins/registry'
import {
  isDefaultArrangement,
  moveWidgetInLayout,
  reconcileLayout,
  resizeWidgetInLayout,
  readPersistedLayout,
  resetPersistedLayout,
  writePersistedLayout,
  type GlanceBreakpoint,
  type GlanceLayout,
  type GlanceLayoutItem,
  type GlanceMoveDirection,
  type GlanceResizeDirection,
  type GlanceWidgetId,
} from './store'

/** Widgets' own existing breakpoints (`skin.css`'s `@media` cutoffs) —
 * the default, but not universal: Paper's own cutoffs are 1000px/560px,
 * so it passes its own `breakpoints` rather than use these. */
const DEFAULT_BREAKPOINTS: Record<GlanceBreakpoint, number> = { lg: 980, sm: 480, xs: 0 }
const BREAKPOINT_IDS: readonly GlanceBreakpoint[] = ['lg', 'sm', 'xs']
const DEFAULT_COLS: Record<GlanceBreakpoint, number> = { lg: 4, sm: 2, xs: 1 }

export interface GlanceGridWidget {
  id: GlanceWidgetId
  /** The widget's own top-level element (e.g. a `<section className="mc-w ...">`)
   * — GlanceGrid clones it with the `key` react-grid-layout needs to match
   * it against its layout entry; react-grid-layout itself positions it via
   * an inline style, so the element needs no layout CSS of its own. */
  node: ReactElement
}

interface GlanceGridProps {
  skin: MissionControlSkinId
  defaultLayout: GlanceLayout
  widgets: readonly GlanceGridWidget[]
  /** Column counts per breakpoint — defaults to a uniform 4/2/1 (Widgets'
   * own grid). A skin whose bento shape needs a different column count
   * (Paper's 6-wide named-area grid) passes its own. */
  cols?: Partial<Record<GlanceBreakpoint, number>>
  /** Pixel breakpoint cutoffs — defaults to Widgets' own 980px/480px.
   * A skin whose `skin.css` uses different cutoffs (Paper's 1000px/560px)
   * passes its own, so the tile grid reflows in step with the rest of
   * that skin's page, not react-grid-layout's stock breakpoint set. */
  breakpoints?: Partial<Record<GlanceBreakpoint, number>>
}

interface GlanceGridActions {
  moveWidget: (id: GlanceWidgetId, direction: GlanceMoveDirection) => void
  resizeWidget: (id: GlanceWidgetId, direction: GlanceResizeDirection) => void
}

/** react-grid-layout's own drag/resize is pointer-only — verified against
 * react-draggable's and react-resizable's source, neither wires a single
 * keydown handler or ARIA attribute (mc-custom-layout epic, PRP 04). This
 * context is the keyboard-operable fallback: `GlanceWidgetControls`
 * consumes it, calling `store.ts`'s `moveWidgetInLayout`/
 * `resizeWidgetInLayout` — the same collision-resolving primitives
 * react-grid-layout's own mouse drag uses internally, unit-tested in
 * `store.test.ts` since this component itself has no test harness. */
const GlanceGridActionsContext = createContext<GlanceGridActions | null>(null)

export function useGlanceGridActions(): GlanceGridActions | null {
  return useContext(GlanceGridActionsContext)
}

/** Small keyboard-operable move/resize control, rendered by each skin's own
 * Tile/Widget component next to the mouse-only drag grip (mc-custom-layout
 * epic, PRP 04's accessibility fallback). Renders nothing outside a
 * `<GlanceGrid>` tree. */
export function GlanceWidgetControls({ id }: { id: GlanceWidgetId }) {
  const actions = useGlanceGridActions()
  const t = useTranslations('missionControl')
  if (!actions) return null
  return (
    <div className="mc-gw-controls" role="group" aria-label={t('layout.controlsLabel')}>
      <button type="button" className="mc-gw-btn" onClick={() => actions.moveWidget(id, 'left')} aria-label={t('layout.moveLeft')}>
        <span aria-hidden="true">←</span>
      </button>
      <button type="button" className="mc-gw-btn" onClick={() => actions.moveWidget(id, 'right')} aria-label={t('layout.moveRight')}>
        <span aria-hidden="true">→</span>
      </button>
      <button type="button" className="mc-gw-btn" onClick={() => actions.moveWidget(id, 'up')} aria-label={t('layout.moveUp')}>
        <span aria-hidden="true">↑</span>
      </button>
      <button type="button" className="mc-gw-btn" onClick={() => actions.moveWidget(id, 'down')} aria-label={t('layout.moveDown')}>
        <span aria-hidden="true">↓</span>
      </button>
      <button type="button" className="mc-gw-btn" onClick={() => actions.resizeWidget(id, 'shrink')} aria-label={t('layout.shrink')}>
        <span aria-hidden="true">−</span>
      </button>
      <button type="button" className="mc-gw-btn" onClick={() => actions.resizeWidget(id, 'grow')} aria-label={t('layout.grow')}>
        <span aria-hidden="true">+</span>
      </button>
    </div>
  )
}

/** Skin-agnostic, persisted, drag/resize grid for Mission Control's
 * Day-at-a-Glance tiles (mc-custom-layout epic, PRP 01). Wraps
 * react-grid-layout's `ResponsiveGridLayout` + `useContainerWidth` (this
 * package's own v2 replacement for the old `WidthProvider` HOC). */
export function GlanceGrid({ skin, defaultLayout, widgets, cols, breakpoints }: GlanceGridProps) {
  const { width, containerRef, mounted } = useContainerWidth({ measureBeforeMount: true })
  const [layout, setLayout] = useState<GlanceLayout>(defaultLayout)
  const [hasPersisted, setHasPersisted] = useState(false)
  const t = useTranslations('missionControl')

  // Re-reads on skin change too — each skin's GlanceGrid instance is keyed
  // by a different `skin` value at the call site, but this effect also
  // covers the same-instance case defensively.
  useEffect(() => {
    const persisted = readPersistedLayout(skin)
    const next = persisted ? reconcileLayout(persisted, defaultLayout) : defaultLayout
    setLayout(next)
    // Same rule the write path uses: a stored arrangement that IS the default
    // is not a customization, so it doesn't earn a Reset button.
    setHasPersisted(persisted !== null && !isDefaultArrangement(next, defaultLayout))
    // defaultLayout is a per-render-stable module constant at every call site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skin])

  const widgetIds = useMemo(() => new Set(widgets.map((widget) => widget.id)), [widgets])

  const layouts = useMemo<ResponsiveLayouts<GlanceBreakpoint>>(() => {
    const result = {} as ResponsiveLayouts<GlanceBreakpoint>
    for (const bp of BREAKPOINT_IDS) {
      // Drop any id `widgets` no longer renders (e.g. a widget retired
      // after the owner already persisted a layout including it).
      result[bp] = layout[bp].filter((item) => widgetIds.has(item.i)) as RglLayout
    }
    return result
  }, [layout, widgetIds])

  const resolvedCols = { ...DEFAULT_COLS, ...cols }
  const resolvedBreakpoints = { ...DEFAULT_BREAKPOINTS, ...breakpoints }
  const breakpoint = getBreakpointFromWidth(resolvedBreakpoints, width) as GlanceBreakpoint
  const activeCols = resolvedCols[breakpoint]

  /** Stores an arrangement, or CLEARS the key when the arrangement is just
   * the default again — see `isDefaultArrangement`'s own note: without this,
   * "Reset layout" cleared localStorage and then `onLayoutChange` (which
   * fires for the reset's own programmatic layout change too) re-wrote a copy
   * of the default a tick later, so the Reset button never went away. */
  function persist(next: GlanceLayout) {
    setLayout(next)
    if (isDefaultArrangement(next, defaultLayout)) {
      setHasPersisted(false)
      resetPersistedLayout(skin)
    } else {
      setHasPersisted(true)
      writePersistedLayout(skin, next)
    }
  }

  function commit(nextForBreakpoint: GlanceLayoutItem[]) {
    persist({ ...layout, [breakpoint]: nextForBreakpoint })
  }

  function handleLayoutChange(_current: RglLayout, all: ResponsiveLayouts<GlanceBreakpoint>) {
    persist({
      lg: (all.lg as GlanceLayoutItem[] | undefined) ?? layout.lg,
      sm: (all.sm as GlanceLayoutItem[] | undefined) ?? layout.sm,
      xs: (all.xs as GlanceLayoutItem[] | undefined) ?? layout.xs,
    })
  }

  function handleReset() {
    resetPersistedLayout(skin)
    setLayout(defaultLayout)
    setHasPersisted(false)
  }

  const actions: GlanceGridActions = {
    moveWidget(id, direction) {
      commit(moveWidgetInLayout(layout[breakpoint], id, direction, activeCols))
    },
    resizeWidget(id, direction) {
      commit(resizeWidgetInLayout(layout[breakpoint], id, direction, activeCols))
    },
  }

  return (
    <GlanceGridActionsContext.Provider value={actions}>
      <div ref={containerRef} className="mc-glance-grid">
        {hasPersisted && (
          <button type="button" className="mc-gw-reset" onClick={handleReset}>
            {t('layout.reset')}
          </button>
        )}
        {mounted && (
          <ResponsiveGridLayout
            width={width}
            breakpoints={resolvedBreakpoints}
            cols={resolvedCols}
            layouts={layouts}
            rowHeight={170}
            margin={[14, 14]}
            containerPadding={[0, 0]}
            /* top/left, NOT react-grid-layout's default `transform` strategy
             * (mc-custom-layout epic — found live in a browser, PRP 06). Every
             * skin runs an entrance animation (`.mc-in`/`.mc-settle`) on the
             * very element react-grid-layout positions, and per the CSS
             * cascade an animation-origin declaration outranks the inline
             * `style` attribute — with `animation-fill-mode: both` the last
             * keyframe's `transform` then pins the tile FOREVER. The default
             * strategy's `transform: translate(x, y)` was being silently
             * overwritten, stacking all six tiles at the container origin
             * (width/height still landed, which is why they rendered as
             * differently-sized cards piled on one spot). `absoluteStrategy`
             * positions via `top`/`left` instead, leaving `transform` free
             * for each skin's own entrance/hover/drag-lift motion. */
            positionStrategy={absoluteStrategy}
            dragConfig={{ handle: '.mc-gw-drag' }}
            resizeConfig={{ handles: ['se'] }}
            onLayoutChange={handleLayoutChange}
          >
            {widgets.map((widget) => cloneElement(widget.node, { key: widget.id }))}
          </ResponsiveGridLayout>
        )}
      </div>
    </GlanceGridActionsContext.Provider>
  )
}
