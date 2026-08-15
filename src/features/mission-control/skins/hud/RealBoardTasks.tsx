'use client'

import { useMemo } from 'react'
import { useTranslations } from 'next-intl'
import { useTasks } from '@/features/tasks/hooks/useTasks'
import { useProjects } from '@/features/projects/hooks/useProjects'

/**
 * Real, genuinely in-progress board tasks, grouped by project
 * (mission-control epic, PRP 04 §1) — a section distinct from the fixture
 * task board, never merged into one list. The two vocabularies differ, the
 * two time bases differ (fixture "now" vs. the real clock), and this data
 * isn't fictional; keeping them visually separate is the whole design,
 * not a shortcut.
 *
 * Reads through the SAME `useTasks`/`useProjects` hooks `/board` itself
 * uses (shared store, shared realtime subscription, shared local-first
 * cache) rather than a second fetch path. Both degrade to an empty list on
 * failure (no Supabase, a network error) rather than throwing — this
 * section must never make the fixture half of the page look broken.
 */
export function RealBoardTasks() {
  const t = useTranslations('missionControl.boardTasks')
  const { tasks } = useTasks()
  const { projects } = useProjects()

  const inProgress = useMemo(() => tasks.filter((task) => task.status === 'in_progress'), [tasks])

  const grouped = useMemo(() => {
    const byProject = new Map<string | null, typeof inProgress>()
    for (const task of inProgress) {
      const key = task.project_id
      const bucket = byProject.get(key) ?? []
      bucket.push(task)
      byProject.set(key, bucket)
    }
    return byProject
  }, [inProgress])

  if (inProgress.length === 0) {
    return (
      <section>
        <h2 className="text-sm font-semibold text-foreground">{t('title')}</h2>
        <p className="mt-1 text-xs text-muted">{t('subtitle')}</p>
        <p className="mt-3 text-xs text-muted">{t('empty')}</p>
      </section>
    )
  }

  return (
    <section>
      <h2 className="text-sm font-semibold text-foreground">{t('title')}</h2>
      <p className="mt-1 text-xs text-muted">{t('subtitle')}</p>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[...grouped.entries()].map(([projectId, projectTasks]) => {
          const project = projectId ? projects.find((p) => p.id === projectId) : null
          return (
            <div key={projectId ?? 'none'} className="solid-card p-3">
              <div className="flex items-center gap-1.5">
                {project && (
                  <span className="size-2 shrink-0 rounded-full" style={{ background: project.color }} aria-hidden="true" />
                )}
                <h3 className="text-xs font-semibold text-foreground">{project?.name ?? t('noProject')}</h3>
              </div>
              <div className="mt-2 flex flex-col gap-1.5">
                {projectTasks.map((task) => (
                  <a key={task.id} href="/board" className="rounded-lg border border-border-subtle bg-card/60 p-2 text-xs text-foreground hover:border-border-accent">
                    {task.title}
                  </a>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
