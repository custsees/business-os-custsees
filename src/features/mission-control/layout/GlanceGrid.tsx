'use client'

import { cloneElement, useEffect, useMemo, useState, type ReactElement } from 'react'
import { ResponsiveGridLayout, useContainerWidth, type Layout as RglLayout, type ResponsiveLayouts } from 'react-grid-layout'
import 'react-grid-layout/css/styles.css'
import type { MissionControlSkinId } from '../skins/registry'
import {
  reconcileLayout,
  readPersistedLayout,
  writePersistedLayout,
  type GlanceBreakpoint,
  type GlanceLayout,
  type GlanceLayoutItem,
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

/** Skin-agnostic, persisted, drag/resize grid for Mission Control's
 * Day-at-a-Glance tiles (mc-custom-layout epic, PRP 01). Wraps
 * react-grid-layout's `ResponsiveGridLayout` + `useContainerWidth` (this
 * package's own v2 replacement for the old `WidthProvider` HOC). */
export function GlanceGrid({ skin, defaultLayout, widgets, cols, breakpoints }: GlanceGridProps) {
  const { width, containerRef, mounted } = useContainerWidth({ measureBeforeMount: true })
  const [layout, setLayout] = useState<GlanceLayout>(defaultLayout)

  // Re-reads on skin change too — each skin's GlanceGrid instance is keyed
  // by a different `skin` value at the call site, but this effect also
  // covers the same-instance case defensively.
  useEffect(() => {
    const persisted = readPersistedLayout(skin)
    setLayout(persisted ? reconcileLayout(persisted, defaultLayout) : defaultLayout)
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

  function handleLayoutChange(_current: RglLayout, all: ResponsiveLayouts<GlanceBreakpoint>) {
    const next: GlanceLayout = {
      lg: (all.lg as GlanceLayoutItem[] | undefined) ?? layout.lg,
      sm: (all.sm as GlanceLayoutItem[] | undefined) ?? layout.sm,
      xs: (all.xs as GlanceLayoutItem[] | undefined) ?? layout.xs,
    }
    setLayout(next)
    writePersistedLayout(skin, next)
  }

  return (
    <div ref={containerRef} className="mc-glance-grid">
      {mounted && (
        <ResponsiveGridLayout
          width={width}
          breakpoints={resolvedBreakpoints}
          cols={resolvedCols}
          layouts={layouts}
          rowHeight={170}
          margin={[14, 14]}
          containerPadding={[0, 0]}
          dragConfig={{ handle: '.mc-gw-drag' }}
          resizeConfig={{ handles: ['se'] }}
          onLayoutChange={handleLayoutChange}
        >
          {widgets.map((widget) => cloneElement(widget.node, { key: widget.id }))}
        </ResponsiveGridLayout>
      )}
    </div>
  )
}
