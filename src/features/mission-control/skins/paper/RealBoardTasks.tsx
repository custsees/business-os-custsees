'use client'

import { useMemo } from 'react'
import { useTranslations } from 'next-intl'
import { useTasks } from '@/features/tasks/hooks/useTasks'
import { useProjects } from '@/features/projects/hooks/useProjects'

/**
 * Real, genuinely in-progress board tasks, grouped by project — Paper skin
 * (mission-control-skins epic, PRP 02). Same data path as the hud skin's
 * version (`useTasks`/`useProjects`, the app's own hooks — never a second
 * fetch), kept visually distinct from the fixture board above it, same as
 * every skin must (mission-control epic, decision 1 / hazard 3).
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
      <div className="mc-sec mc-settle" style={{ '--mc-d': '520ms', marginTop: '40px' } as React.CSSProperties}>
        <h2 className="mc-sec-title">
          {t('title')} <span className="mc-pip" aria-hidden="true" style={{ display: 'inline-block', marginLeft: '4px' }} />
        </h2>
      </div>
      <p className="mc-standfirst" style={{ marginTop: '-8px', marginBottom: '14px' }}>{t('subtitle')}</p>

      {inProgress.length === 0 ? (
        <p className="mc-empty">{t('empty')}</p>
      ) : (
        <div className="mc-projects mc-settle" style={{ '--mc-d': '540ms' } as React.CSSProperties}>
          {[...grouped.entries()].map(([projectId, projectTasks]) => {
            const project = projectId ? projects.find((p) => p.id === projectId) : null
            return (
              <div key={projectId ?? 'none'} className="mc-slab mc-proj" style={{ '--mc-edge': 'var(--mc-cobalt)' } as React.CSSProperties}>
                <div className="mc-proj-head">
                  <span className="mc-blob" style={{ background: project?.color ?? 'rgb(var(--mc-neutral))' }} aria-hidden="true">
                    {(project?.name ?? '·').charAt(0).toUpperCase()}
                  </span>
                  <h4 className="mc-proj-title">{project?.name ?? t('noProject')}</h4>
                </div>
                {projectTasks.map((task) => (
                  <a key={task.id} href="/board" className="mc-proj-link">
                    {task.title}
                    <span className="mc-proj-link-arrow" aria-hidden="true">→</span>
                  </a>
                ))}
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}
