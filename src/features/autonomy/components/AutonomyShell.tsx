'use client'

import { useTranslations } from 'next-intl'
import { Grid3x3, Gauge, Blocks, Radar, type LucideIcon } from 'lucide-react'
import { useAutonomyParams } from '../hooks/useAutonomyParams'
import type { AutonomyViewId } from '../types'
import { CoverageView } from './CoverageView'
import { BoardView } from './board/BoardView'
import { MapView } from './map/MapView'
import { BlueprintsView } from './blueprints/BlueprintsView'
import { DemoBadge } from '@/shared/components/DemoBadge'

/**
 * Rail shell for /autonomia (PRP 01). Copies the DeckShell/FinancesShell
 * pattern deliberately rather than extracting a shared component — see the
 * epic README's "Deliberate non-goals": this is the third consumer, but the
 * refactor would touch two already-shipped surfaces this epic must not
 * change. Horizontal strip on mobile, vertical rail on desktop, ?view= URL
 * state, no drawer state.
 *
 * All three views render an honest empty state in this PRP — PRP 02-06 fill
 * them in. Shipping the IA now (not just `board`) means PRP 05 doesn't have
 * to restructure the shell to add tabs later.
 */

interface RailItem {
  id: AutonomyViewId
  icon: LucideIcon
}

const RAIL_ITEMS: RailItem[] = [
  { id: 'board', icon: Grid3x3 },
  { id: 'map', icon: Radar },
  { id: 'coverage', icon: Gauge },
  { id: 'blueprints', icon: Blocks },
]

function EmptyView({ label }: { label: string }) {
  return (
    <div className="flex h-full min-h-[320px] items-center justify-center rounded-xl border border-dashed border-border-subtle p-8 text-center text-sm text-muted">
      {label}
    </div>
  )
}

export function AutonomyShell() {
  const t = useTranslations('autonomy')
  const { view, navigate } = useAutonomyParams()

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-2 border-b border-border-subtle px-4 py-2.5">
        <h1 className="text-sm font-semibold tracking-[0.18em] uppercase text-foreground">{t('title')}</h1>
        <DemoBadge />
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-border-subtle px-2 py-1.5 md:w-44 md:flex-col md:overflow-y-auto md:border-b-0 md:border-r md:px-2 md:py-3">
          {RAIL_ITEMS.map(({ id, icon: Icon }) => {
            const isActive = view === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => navigate(id)}
                className={`nav-item w-auto shrink-0 whitespace-nowrap text-sm md:w-full md:text-xs ${isActive ? 'nav-item-active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon className="size-5 md:size-[15px]" />
                <span className="truncate">{t(`nav.${id}`)}</span>
              </button>
            )
          })}
        </nav>

        <main className="min-h-0 flex-1 overflow-y-auto p-3 md:p-4">
          {view === 'board' && <BoardView />}
          {view === 'map' && <MapView />}
          {view === 'coverage' && <CoverageView />}
          {view === 'blueprints' && <BlueprintsView />}
        </main>
      </div>
    </div>
  )
}
