'use client'

import { useMemo } from 'react'
import type { CSSProperties } from 'react'
import { useTranslations } from 'next-intl'
import { useTasks } from '@/features/tasks/hooks/useTasks'
import { useProjects } from '@/features/projects/hooks/useProjects'

/**
 * Real, genuinely in-progress board tasks, grouped by project — Widgets
 * skin (mission-control-skins epic, PRP 03). Same data path as every other
 * skin (`useTasks`/`useProjects`), kept visually distinct from the fixture
 * board above it.
 *
 * Deliberately NOT demo-mode-aware (demo-mode epic, PRP 04, hazard 6):
 * `useTasks`/`useProjects` stayed untouched when `/board` grew its own demo
 * tree, so this section shows real board data unconditionally, regardless
 * of whether Mission Control's own fixtures are on or off.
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
      <div className="mc-sec mc-in" style={{ '--mc-d': '380ms' } as CSSProperties}>
        <h2 className="mc-sec-title">
          {t('title')} <span className="mc-live-dot" aria-hidden="true" style={{ display: 'inline-block', marginLeft: '4px' }} />
        </h2>
      </div>

      {inProgress.length === 0 ? (
        <p className="mc-empty">{t('empty')}</p>
      ) : (
        <div className="mc-proj-grid mc-in" style={{ '--mc-d': '400ms' } as CSSProperties}>
          {[...grouped.entries()].map(([projectId, projectTasks]) => {
            const project = projectId ? projects.find((p) => p.id === projectId) : null
            return (
              <div key={projectId ?? 'none'} className="mc-proj-card">
                <div className="mc-proj-head">
                  <span className="mc-proj-icon" style={{ background: project?.color ?? 'rgb(var(--mc-neutral))', '--mc-icon-rgb': 'var(--mc-neutral)' } as CSSProperties}>
                    {(project?.name ?? '·').charAt(0).toUpperCase()}
                  </span>
                  <h4 className="mc-proj-title">{project?.name ?? t('noProject')}</h4>
                </div>
                {projectTasks.map((task) => (
                  <a key={task.id} href="/board" className="mc-proj-link">{task.title}</a>
                ))}
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}
