'use client'

import { useEffect, useState } from 'react'
import type { Rect } from '../lib/placement'

const ANCHOR_TIMEOUT_MS = 2000

function measure(el: Element): Rect {
  const r = el.getBoundingClientRect()
  return { x: r.left, y: r.top, width: r.width, height: r.height }
}

function query(selector: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-tour="${selector}"]`)
}

/** Finds and tracks the `[data-tour="<selector>"]` element for the current
 * step. Re-measures on resize, scroll (capture phase, so inner scroll
 * containers count), and via a ResizeObserver on the anchor — throttled
 * through requestAnimationFrame, the same idiom dashboard-shell.tsx already
 * uses for its visual-viewport sync.
 *
 * A step's route may just have changed and the anchor might not exist yet
 * (page still rendering) — polls via MutationObserver with a hard 2s
 * timeout, then gives up (null = the caller falls back to the unanchored
 * card). anchors.test.ts is what prevents a truly missing element from
 * shipping; this is only the runtime seatbelt for the render race. */
export function useAnchorRect(selector: string | null, reducedMotion: boolean): Rect | null {
  const [rect, setRect] = useState<Rect | null>(null)

  useEffect(() => {
    if (!selector) {
      setRect(null)
      return
    }

    let cancelled = false
    let rafId = 0
    let resizeObserver: ResizeObserver | null = null
    let mutationObserver: MutationObserver | null = null
    let timeoutId: ReturnType<typeof setTimeout> | undefined

    const scheduleMeasure = () => {
      cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(() => {
        const el = query(selector)
        if (el) setRect(measure(el))
      })
    }

    const attach = (el: HTMLElement) => {
      el.scrollIntoView({ block: 'center', behavior: reducedMotion ? 'auto' : 'smooth' })
      scheduleMeasure()
      resizeObserver = new ResizeObserver(scheduleMeasure)
      resizeObserver.observe(el)
      window.addEventListener('resize', scheduleMeasure)
      window.addEventListener('scroll', scheduleMeasure, true)
    }

    setRect(null)
    const existing = query(selector)
    if (existing) {
      attach(existing)
    } else {
      mutationObserver = new MutationObserver(() => {
        const found = query(selector)
        if (found) {
          mutationObserver?.disconnect()
          mutationObserver = null
          if (timeoutId) clearTimeout(timeoutId)
          if (!cancelled) attach(found)
        }
      })
      mutationObserver.observe(document.body, { childList: true, subtree: true })
      timeoutId = setTimeout(() => {
        mutationObserver?.disconnect()
        mutationObserver = null
        if (!cancelled && !query(selector) && process.env.NODE_ENV !== 'production') {
          // eslint-disable-next-line no-console
          console.warn(`[guide] tour anchor "${selector}" never appeared — falling back to the unanchored card`)
        }
      }, ANCHOR_TIMEOUT_MS)
    }

    return () => {
      cancelled = true
      cancelAnimationFrame(rafId)
      resizeObserver?.disconnect()
      mutationObserver?.disconnect()
      if (timeoutId) clearTimeout(timeoutId)
      window.removeEventListener('resize', scheduleMeasure)
      window.removeEventListener('scroll', scheduleMeasure, true)
    }
  }, [selector, reducedMotion])

  return rect
}
