'use client'

import { useTranslations } from 'next-intl'
import { computeMomentum, type MomentumRing } from '../../lib/momentum'
import type { MissionTask } from '../../types'

// `--mc-*` custom properties hold bare "R, G, B" triplets (see skin.css),
// so every color reference here wraps them in rgb(...) — an SVG `stroke`
// attribute given the bare triplet directly is invalid CSS.
const RINGS: ReadonlyArray<{ key: keyof ReturnType<typeof computeMomentum>; radius: number; colorVar: string; ringClass: string }> = [
  { key: 'urgentHandled', radius: 54, colorVar: 'rgb(var(--mc-red))', ringClass: 'mc-ring-r1' },
  { key: 'repliesSent', radius: 42, colorVar: 'rgb(var(--mc-green))', ringClass: 'mc-ring-r2' },
  { key: 'meetingsDone', radius: 30, colorVar: 'rgb(var(--mc-blue))', ringClass: 'mc-ring-r3' },
]

function circumference(radius: number): number {
  return 2 * Math.PI * radius
}

/**
 * "Today's momentum" — three completed/total rings (mission-control-skins
 * epic, PRP 03). Purely a rendering layer over `lib/momentum.ts`'s
 * `computeMomentum`, which owns every real number here (see that file for
 * why ring 1's denominator is deliberately seed-derived, not current-list
 * derived).
 *
 * Decorative AND informational, so the SVG is `aria-hidden` and the legend
 * — which already states each value in words — is what a screen reader
 * actually reads; the rings are never the only place a value exists.
 */
export function MomentumRings({ tasks }: { tasks: readonly MissionTask[] }) {
  const t = useTranslations('missionControl.momentum')
  const rings = computeMomentum(tasks)

  return (
    <div className="mc-rings-widget">
      <svg width="132" height="132" viewBox="0 0 132 132" aria-hidden="true">
        <g transform="translate(66,66) rotate(-90)">
          {RINGS.map(({ key, radius }) => (
            <circle key={`track-${key}`} r={radius} fill="none" stroke="rgba(120,120,128,0.14)" strokeWidth="12" />
          ))}
          {RINGS.map(({ key, radius, colorVar, ringClass }) => {
            const ring: MomentumRing = rings[key]
            const c = circumference(radius)
            const ratio = ring.ratio ?? 0
            const offset = c * (1 - ratio)
            return (
              <circle
                key={key}
                className={ringClass}
                r={radius}
                fill="none"
                stroke={colorVar}
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={c}
                strokeDashoffset={offset}
              />
            )
          })}
        </g>
      </svg>
      <div className="mc-ring-legend">
        {RINGS.map(({ key, colorVar }) => {
          const ring: MomentumRing = rings[key]
          return (
            <div key={key} className="mc-leg-item">
              <span className="mc-leg-dot" style={{ background: colorVar }} aria-hidden="true" />
              <div>
                <div className="mc-leg-value mc-num">
                  {ring.ratio === null ? t('noData') : `${Math.round(ring.ratio * 100)}%`}
                </div>
                <div className="mc-leg-label">{t(key)}</div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
