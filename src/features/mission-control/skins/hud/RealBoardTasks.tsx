'use client'

import { useMemo } from 'react'
import type { CSSProperties } from 'react'
import { useTranslations } from 'next-intl'
import { useTasks } from '@/features/tasks/hooks/useTasks'
import { useProjects } from '@/features/projects/hooks/useProjects'

/**
 * Real, genuinely in-progress board tasks, grouped by project — HUD skin
 * (mission-control-skins epic, PRP 04). Same data path as every other skin
 * (`useTasks`/`useProjects`), kept visually distinct from the fixture
 * board above it.
 *
 * Deliberately NOT demo-mode-aware (demo-mode epic, PRP 04, hazard 6):
 * `useTasks`/`useProjects` were left untouched when `/board` grew its own
 * demo tree, so this section shows real board data unconditionally,
 * regardless of whether Mission Control's own fixtures are on or off — the
 * one section on this page that never goes fictional.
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

  return (
    <>
      <div className="mc-section-head mc-in" style={{ '--mc-d': '380ms' } as CSSProperties}>
        <div className="mc-section-title">
          <h2>{t('title')}</h2>
          <span className="mc-live-dot" aria-hidden="true" />
        </div>
      </div>
      <p className="text-xs text-muted -mt-2 mb-3">{t('subtitle')}</p>

      {inProgress.length === 0 ? (
        <p className="mc-empty">{t('empty')}</p>
      ) : (
        <div className="mc-proj-grid mc-in" style={{ '--mc-d': '400ms' } as CSSProperties}>
          {[...grouped.entries()].map(([projectId, projectTasks]) => {
            const project = projectId ? projects.find((p) => p.id === projectId) : null
            return (
              <div key={projectId ?? 'none'} className="mc-proj-card">
                <div className="mc-proj-head">
                  {project && <span className="size-2 shrink-0 rounded-full" style={{ background: project.color }} aria-hidden="true" />}
                  <h3>{project?.name ?? t('noProject')}</h3>
                </div>
                {projectTasks.map((task) => (
                  <a key={task.id} href="/board" className="mc-link-row">{task.title}</a>
                ))}
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}
