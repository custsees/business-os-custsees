'use client'

import { useCallback, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import {
  Home,
  Zap,
  Bot,
  Clock3,
  Network,
  FolderKanban,
  MessagesSquare,
  CalendarRange,
  Telescope,
  RefreshCw,
  FlaskConical,
  ChevronDown,
  Library,
  WifiOff,
  type LucideIcon,
} from 'lucide-react'
import { ThemeToggle } from '@/shared/components/ThemeToggle'
import { useToast } from '@/shared/components/toast'
import { useDeckOverview } from '../hooks/useDeckOverview'
import { relativeTime } from '../lib/format'
import type { DeckViewId } from '../types'
import { HomeView } from './home/HomeView'
import { ComingSoon } from './ComingSoon'
import { SkillsView } from './library/SkillsView'
import { AgentsView } from './library/AgentsView'
import { CronsView } from './library/CronsView'
import { MapView } from './map/MapView'
import { SessionsView } from './sessions/SessionsView'
import { ProjectsView } from './projects/ProjectsView'
import { TimelineView } from './timeline/TimelineView'
import { RecallView } from './recall/RecallView'

interface RailItem {
  id: DeckViewId
  icon: LucideIcon
}

const TOP_ITEMS: RailItem[] = [{ id: 'home', icon: Home }]
// Grupo colapsable "Library" — la organización de referencia del epic:
// una sección con vistas hijas relacionadas.
const LIBRARY_ITEMS: RailItem[] = [
  { id: 'skills', icon: Zap },
  { id: 'agents', icon: Bot },
  { id: 'crons', icon: Clock3 },
]
const BOTTOM_ITEMS: RailItem[] = [
  { id: 'map', icon: Network },
  { id: 'projects', icon: FolderKanban },
  { id: 'sessions', icon: MessagesSquare },
  { id: 'timeline', icon: CalendarRange },
  { id: 'recall', icon: Telescope },
]

const ALL_VIEWS = new Set<string>([...TOP_ITEMS, ...LIBRARY_ITEMS, ...BOTTOM_ITEMS].map((i) => i.id))

export function DeckShell() {
  const t = useTranslations('deck')
  const locale = useLocale()
  const router = useRouter()
  const searchParams = useSearchParams()
  const toast = useToast()
  const { overview, loading, scanning, error, demo, refresh, rescan, toggleDemo } = useDeckOverview()
  const [libraryOpen, setLibraryOpen] = useState(true)

  const rawView = searchParams.get('view') ?? 'home'
  const view: DeckViewId = ALL_VIEWS.has(rawView) ? (rawView as DeckViewId) : 'home'

  const navigate = useCallback(
    (next: DeckViewId) => {
      router.replace(next === 'home' ? '/deck' : `/deck?view=${next}`, { scroll: false })
    },
    [router],
  )

  const handleRescan = useCallback(async () => {
    const ok = await rescan()
    if (ok) toast.success(t('toast.rescanDone'))
    else toast.error(t('toast.rescanFailed'))
  }, [rescan, toast, t])

  const scannedAgo = relativeTime(overview?.inventory?.scannedAt, locale)

  const renderItem = (item: RailItem, nested = false) => {
    const Icon = item.icon
    const isActive = view === item.id
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => navigate(item.id)}
        className={`nav-item w-auto shrink-0 whitespace-nowrap text-sm md:w-full md:text-xs ${nested ? 'nav-item-nested' : ''} ${isActive ? 'nav-item-active' : ''}`}
        aria-current={isActive ? 'page' : undefined}
      >
        <Icon className="size-5 md:size-[15px]" />
        <span className="truncate">{t(`nav.${item.id}`)}</span>
      </button>
    )
  }

  return (
    <div className="deck-surface flex h-full min-h-0 flex-col">
      {/* Header */}
      <header className="flex flex-wrap items-center gap-2 border-b border-border-subtle px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="deck-title text-sm font-semibold tracking-[0.18em] uppercase">{t('title')}</h1>
          {demo && (
            <span className="deck-chip deck-chip-demo" title={t('demoHint')}>
              {t('demoBadge')}
            </span>
          )}
          {overview?.daemonOffline && !demo && (
            <span className="deck-chip deck-chip-warn" title={t('daemonOfflineHint')}>
              <WifiOff className="size-3" />
              {t('daemonOffline')}
            </span>
          )}
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          {scannedAgo && !demo && (
            <span className="hidden text-[11px] text-muted sm:inline" title={overview?.inventory?.scannedAt ?? undefined}>
              {t('scannedAgo', { ago: scannedAgo })}
            </span>
          )}
          <button
            type="button"
            onClick={toggleDemo}
            className={`deck-chip-btn ${demo ? 'deck-chip-btn-active' : ''}`}
            title={t('demoHint')}
          >
            <FlaskConical className="size-3.5" />
            <span className="hidden sm:inline">{t('demoToggle')}</span>
          </button>
          <button
            type="button"
            onClick={handleRescan}
            disabled={scanning}
            className="deck-chip-btn"
            title={t('rescanHint')}
          >
            <RefreshCw className={`size-3.5 ${scanning ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{scanning ? t('rescanning') : t('rescan')}</span>
          </button>
          <ThemeToggle compact binary />
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {/* Rail: strip horizontal en móvil, columna en desktop */}
        <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-border-subtle px-2 py-1.5 md:w-44 md:flex-col md:overflow-y-auto md:border-b-0 md:border-r md:px-2 md:py-3">
          {TOP_ITEMS.map((i) => renderItem(i))}
          <button
            type="button"
            onClick={() => setLibraryOpen((v) => !v)}
            className="nav-item hidden w-full shrink-0 text-sm text-muted md:flex md:text-xs"
            aria-expanded={libraryOpen}
          >
            <Library className="size-[15px]" />
            <span className="flex-1 text-left">{t('nav.library')}</span>
            <ChevronDown className={`size-3.5 transition-transform ${libraryOpen ? '' : '-rotate-90'}`} />
          </button>
          {/* En móvil el grupo no colapsa (el strip ya es compacto). */}
          <div className={`contents ${libraryOpen ? '' : 'md:hidden'}`}>
            {LIBRARY_ITEMS.map((i) => renderItem(i, true))}
          </div>
          {BOTTOM_ITEMS.map((i) => renderItem(i))}
        </nav>

        {/* Outlet */}
        <main className="min-h-0 flex-1 overflow-y-auto p-3 md:p-4">
          {view === 'home' && <HomeView overview={overview} loading={loading} error={error} onRetry={refresh} />}
          {(view === 'skills' || view === 'agents' || view === 'crons') && (
            overview ? (
              view === 'skills' ? <SkillsView overview={overview} />
                : view === 'agents' ? <AgentsView overview={overview} />
                : <CronsView overview={overview} />
            ) : (
              // Misma geometría de carga que Home (sin brincos).
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="deck-card deck-skeleton h-[130px]" />
                ))}
              </div>
            )
          )}
          {view === 'map' && (
            overview ? <MapView overview={overview} /> : <div className="deck-card deck-skeleton h-full min-h-[420px]" />
          )}
          {view === 'sessions' && (
            overview ? <SessionsView overview={overview} /> : (
              <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="deck-card deck-skeleton h-[90px]" />
                ))}
              </div>
            )
          )}
          {view === 'projects' && <ProjectsView demo={demo} />}
          {view === 'timeline' && (
            overview ? <TimelineView overview={overview} /> : <div className="deck-card deck-skeleton h-[220px]" />
          )}
          {view === 'recall' && <RecallView />}
          {view !== 'home' && view !== 'skills' && view !== 'agents' && view !== 'crons' && view !== 'map' && view !== 'sessions' && view !== 'projects' && view !== 'timeline' && view !== 'recall' && <ComingSoon view={view} />}
        </main>
      </div>
    </div>
  )
}
