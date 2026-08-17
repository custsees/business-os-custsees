'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations, useLocale } from 'next-intl'
import type { Locale } from '@/i18n/config'
import { Bot, FolderKanban, PlugZap, Cable } from 'lucide-react'
import { useDeckParams } from '../../hooks/useDeckParams'
import { buildAgentsGraph, buildProjectsGraph, mapNodeHref, skillCategoryColor, type MapProject, type MapTask } from '../../lib/graph-model'
import { buildMockMapData } from '../../lib/mock'
import type { DeckOverview } from '../../types'
import { ForceGraph } from './ForceGraph'
import { EmptyCatalog } from '../library/EmptyCatalog'

type MapMode = 'agents' | 'projects'

interface BoardData {
  projects: MapProject[]
  tasks: MapTask[]
}

export function MapView({ overview }: { overview: DeckOverview }) {
  const t = useTranslations('deck.map')
  const locale = useLocale() as Locale
  const router = useRouter()
  const { params, setParams } = useDeckParams()
  const mode: MapMode = params.get('mode') === 'projects' ? 'projects' : 'agents'

  // Datos del board: en demo vienen del mock; en real, de /api/deck/map (una vez).
  const [board, setBoard] = useState<BoardData | null>(null)
  const demo = overview.mock === true
  useEffect(() => {
    if (mode !== 'projects') return
    if (demo) {
      setBoard(buildMockMapData(locale))
      return
    }
    let cancelled = false
    fetch('/api/deck/map', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) setBoard(data as BoardData)
      })
      .catch(() => {
        if (!cancelled) setBoard({ projects: [], tasks: [] })
      })
    return () => {
      cancelled = true
    }
  }, [mode, demo, locale])

  const agentsGraph = useMemo(() => {
    if (!overview.inventory) return null
    return buildAgentsGraph(overview.inventory, {
      sessions: t('tipSessions'),
      invocations: t('tipInvocations'),
      unassigned: t('unassigned'),
      default: t('tipDefault'),
      actionActive: t('tipActionActive'),
      actionInactive: t('tipActionInactive'),
      actionLastUseOk: t('tipActionLastUseOk'),
      actionLastUseFailed: t('tipActionLastUseFailed'),
      actionNotUsed: t('tipActionNotUsed'),
      actionOriginJob: (id) => t('tipActionOriginJob', { id }),
      actionGeneratedSkill: (id) => t('tipActionGeneratedSkill', { id }),
      actionGeneratedSchedule: (id) => t('tipActionGeneratedSchedule', { id }),
      connectionGrantedTo: (count) => t('tipConnectionGrantedTo', { count }),
      connectionUngranted: t('tipConnectionUngranted'),
      connectionWarning: t('tipConnectionWarning'),
      connectionToolCount: (count) => t('tipConnectionToolCount', { count }),
    })
  }, [overview, t])

  const projectsGraph = useMemo(() => {
    if (!board) return null
    return buildProjectsGraph(board.projects, board.tasks, {
      openTasks: t('tipOpenTasks'),
      noProject: t('noProject'),
      done: t('tipDone'),
    })
  }, [board, t])

  const categories = useMemo(() => {
    const inv = overview.inventory
    if (!inv) return []
    return [...new Set(inv.skills.map((s) => s.category))].sort()
  }, [overview])

  // Agents and Skills moved to /capabilities (PRP 25) — a node click leaves
  // Deck's own params alone and navigates there instead of setting a `view`
  // this shell no longer renders. Skills' tab still supports `?item=` to
  // deep-link straight to a card's detail modal (moved along with it);
  // Agents' tab is the real CRUD editor and has no such deep link, so this
  // only gets you to the right TAB, not the specific agent — an honest
  // reduction in precision, not a broken link.
  const handleNodeClick = (id: string) => {
    const href = mapNodeHref(id)
    if (href) router.push(href)
  }

  const graph = mode === 'agents' ? agentsGraph : projectsGraph
  const empty = graph !== null && graph.nodes.length === 0

  return (
    <div className="deck-fade-in relative flex h-full min-h-[420px] flex-col">
      {/* Controles */}
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <div className="flex gap-1" role="group" aria-label={t('modeLabel')}>
          <button
            type="button"
            onClick={() => setParams({ mode: null })}
            className={`deck-chip-btn ${mode === 'agents' ? 'deck-chip-btn-active' : ''}`}
          >
            <Bot className="size-3.5" aria-hidden="true" />
            {t('modeAgents')}
          </button>
          <button
            type="button"
            onClick={() => setParams({ mode: 'projects' })}
            className={`deck-chip-btn ${mode === 'projects' ? 'deck-chip-btn-active' : ''}`}
          >
            <FolderKanban className="size-3.5" aria-hidden="true" />
            {t('modeProjects')}
          </button>
        </div>
        <p className="ml-auto hidden text-[10px] text-muted sm:block">{t('hint')}</p>
      </div>

      {/* Lienzo */}
      <div className="deck-card relative min-h-0 flex-1 overflow-hidden">
        {graph === null ? (
          <div className="deck-skeleton h-full" />
        ) : empty ? (
          <div className="flex h-full items-center justify-center">
            <EmptyCatalog message={mode === 'agents' ? t('emptyAgents') : t('emptyProjects')} />
          </div>
        ) : (
          <ForceGraph nodes={graph.nodes} links={graph.links} onNodeClick={handleNodeClick} />
        )}

        {/* Leyenda */}
        {graph !== null && !empty && (
          <div className="deck-graph-legend">
            {mode === 'agents' ? (
              <>
                <span className="deck-legend" style={{ ['--legend' as string]: '#8B5CF6' }}>{t('legendAgent')}</span>
                {(overview.inventory?.customActions.length ?? 0) > 0 && (
                  <span className="deck-legend" style={{ ['--legend' as string]: '#14b8a6' }}><PlugZap className="mr-1 inline size-3" aria-hidden="true" />{t('legendAction')}</span>
                )}
                {(overview.inventory?.mcpConnections?.length ?? 0) > 0 && (
                  <span className="deck-legend" style={{ ['--legend' as string]: '#3B82F6' }}><Cable className="mr-1 inline size-3" aria-hidden="true" />{t('legendConnection')}</span>
                )}
                {categories.map((c) => (
                  <span key={c} className="deck-legend" style={{ ['--legend' as string]: skillCategoryColor(c) }}>{c}</span>
                ))}
                <span className="text-muted">{t('legendDelegation')}</span>
              </>
            ) : (
              <>
                <span className="deck-legend" style={{ ['--legend' as string]: 'var(--primary)' }}>{t('legendProject')}</span>
                <span className="deck-legend" style={{ ['--legend' as string]: '#94a3b8' }}>{t('legendTask')}</span>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
