'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useTranslations, useLocale } from 'next-intl'
import { FolderKanban, ExternalLink, CheckCircle2 } from 'lucide-react'
import type { MapProject, MapTask } from '../../lib/graph-model'
import { buildMockMapData } from '../../lib/mock'
import { EmptyCatalog } from '../library/EmptyCatalog'
import type { Locale } from '@/i18n/config'

interface BoardData {
  projects: MapProject[]
  tasks: MapTask[]
}

function ProjectCard({ project, tasks, delay }: { project: MapProject; tasks: MapTask[]; delay: number }) {
  const t = useTranslations('deck.projects')
  const total = tasks.length
  const done = tasks.filter((x) => x.status === 'done').length
  const openCount = total - done
  const pct = total > 0 ? Math.round((done / total) * 100) : 0
  return (
    <Link
      href="/board"
      className="deck-card deck-fade-in flex flex-col gap-2.5 p-4"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-center gap-2">
        <span className="size-3 shrink-0 rounded-full" style={{ background: project.color }} aria-hidden="true" />
        <span className="truncate text-sm font-semibold">{project.name}</span>
        {project.status !== 'active' && <span className="deck-chip">{t('closed')}</span>}
        <ExternalLink className="ml-auto size-3.5 shrink-0 text-muted" aria-hidden="true" />
      </div>
      <div className="flex items-center gap-2">
        <div className="deck-meter">
          <div className="deck-meter-fill" style={{ width: `${Math.max(pct, total === 0 ? 0 : 3)}%`, background: project.color }} />
        </div>
        <span className="shrink-0 text-[10px] text-muted">{pct}%</span>
      </div>
      <div className="flex items-center gap-3 text-[11px] text-muted">
        <span>{t('openTasks', { count: openCount })}</span>
        <span className="inline-flex items-center gap-1">
          <CheckCircle2 className="size-3" aria-hidden="true" />
          {t('doneTasks', { count: done })}
        </span>
      </div>
    </Link>
  )
}

export function ProjectsView({ demo }: { demo: boolean }) {
  const t = useTranslations('deck.projects')
  const locale = useLocale() as Locale
  const [board, setBoard] = useState<BoardData | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (demo) {
      setBoard(buildMockMapData(locale))
      return
    }
    let cancelled = false
    fetch('/api/deck/map', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data: BoardData) => {
        if (!cancelled) setBoard(data)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [demo, locale])

  if (failed) return <EmptyCatalog message={t('loadFailed')} />
  if (board === null) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="deck-card deck-skeleton h-[110px]" />
        ))}
      </div>
    )
  }

  const active = board.projects.filter((p) => p.status === 'active')
  const closed = board.projects.filter((p) => p.status !== 'active')
  const tasksByProject = (id: string) => board.tasks.filter((x) => x.project_id === id)

  if (board.projects.length === 0) return <EmptyCatalog message={t('noProjects')} />

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="deck-card-title mb-2 flex items-center gap-1.5">
          <FolderKanban className="size-3.5" aria-hidden="true" />
          {t('activeProjects')}
        </h2>
        {active.length === 0 ? (
          <EmptyCatalog message={t('noActiveProjects')} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {active.map((p, i) => (
              <ProjectCard key={p.id} project={p} tasks={tasksByProject(p.id)} delay={i * 40} />
            ))}
          </div>
        )}
      </div>
      {closed.length > 0 && (
        <details className="deck-card p-3">
          <summary className="cursor-pointer text-xs font-medium text-muted">{t('closedProjects', { count: closed.length })}</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {closed.map((p, i) => (
              <ProjectCard key={p.id} project={p} tasks={tasksByProject(p.id)} delay={i * 40} />
            ))}
          </div>
        </details>
      )}
    </div>
  )
}
