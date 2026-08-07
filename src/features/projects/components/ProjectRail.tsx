'use client'
import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Plus, FolderPlus, Pencil, CheckCircle2, X } from 'lucide-react'
import { useFiltersStore } from '@/shared/stores/filters-store'
import { useProjects, type ProjectWithCount } from '../hooks/useProjects'
import { ProjectModal } from './ProjectModal'
import { ProjectCloseModal } from './ProjectCloseModal'
import { ClosedProjectModal } from './ClosedProjectModal'

// The project chip rail above the board: "Todas" + one chip per active project
// (color dot + name + open count) + "＋". Clicking a chip filters the board to
// that project; clicking the active one again clears (toggle). Closed projects
// collapse into a "✓ n" chip that opens the analytics modal.
export function ProjectRail() {
  const t = useTranslations('tasks.projects')
  const { active, closed, loading, create, update, close, reopen, remove } = useProjects()
  const projectId = useFiltersStore((s) => s.filters.projectId)
  const setFilter = useFiltersStore((s) => s.setFilter)

  // Modal state: one instance each, retargeted by the selected project.
  const [editModal, setEditModal] = useState<{ open: boolean; project: ProjectWithCount | null }>({ open: false, project: null })
  const [closeModal, setCloseModal] = useState<ProjectWithCount | null>(null)
  const [closedModal, setClosedModal] = useState<ProjectWithCount | null>(null)
  const [showClosed, setShowClosed] = useState(false)

  const toggleFilter = (id: string) => {
    setFilter('projectId', projectId === id ? null : id)
  }

  if (loading && active.length === 0 && closed.length === 0) {
    return <div className="h-8" />
  }

  const hasAny = active.length > 0 || closed.length > 0

  return (
    <div data-tour="board.project-rail" className="flex items-center flex-wrap gap-1.5 mb-3">
      {/* "Todas" — clears the project filter */}
      {hasAny && (
        <button
          onClick={() => setFilter('projectId', null)}
          className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors ${
            projectId === null
              ? 'bg-primary/15 text-primary'
              : 'bg-card-hover text-muted hover:text-foreground/85'
          }`}
        >
          {t('all')}
        </button>
      )}

      {/* Active project chips */}
      {active.map((project) => {
        const isActive = projectId === project.id
        return (
          <span
            key={project.id}
            className={`group flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-full text-[11px] font-medium transition-colors ${
              isActive ? 'bg-card-active text-foreground/90' : 'bg-card-hover text-muted hover:text-foreground/85'
            }`}
          >
            <button onClick={() => toggleFilter(project.id)} className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: project.color }} />
              {project.name}
              {project.open_task_count > 0 && (
                <span className="text-[10px] text-muted/70">{project.open_task_count}</span>
              )}
            </button>
            {/* Edit (opens modal; edit modal also holds Close + Delete via its own buttons) */}
            <button
              onClick={() => setEditModal({ open: true, project })}
              className="opacity-0 group-hover:opacity-100 text-muted/60 hover:text-foreground/85 transition-all"
              aria-label={t('editTitle')}
            >
              <Pencil size={11} />
            </button>
            <button
              onClick={() => setCloseModal(project)}
              className="opacity-0 group-hover:opacity-100 text-muted/60 hover:text-emerald-400/85 transition-all"
              aria-label={t('closeAction')}
            >
              <CheckCircle2 size={12} />
            </button>
          </span>
        )
      })}

      {/* New project */}
      <button
        onClick={() => setEditModal({ open: true, project: null })}
        className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-card-hover text-muted hover:text-primary transition-colors"
      >
        {hasAny ? <Plus size={12} /> : <FolderPlus size={12} />}
        {hasAny ? t('newProject') : t('createFirst')}
      </button>

      {/* Closed projects — collapsed toggle */}
      {closed.length > 0 && (
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setShowClosed((v) => !v)}
            className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-card-hover text-muted/70 hover:text-foreground/70 transition-colors"
          >
            <CheckCircle2 size={11} />
            {t('closedCount', { n: closed.length })}
          </button>
          {showClosed && closed.map((project) => (
            <button
              key={project.id}
              onClick={() => setClosedModal(project)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-card-hover text-muted/60 hover:text-foreground/75 transition-colors line-through decoration-muted/40"
            >
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: project.color }} />
              {project.name}
            </button>
          ))}
          {showClosed && (
            <button onClick={() => setShowClosed(false)} className="text-muted/50 hover:text-foreground/70" aria-label={t('all')}>
              <X size={12} />
            </button>
          )}
        </div>
      )}

      {/* Modals */}
      <ProjectModal
        open={editModal.open}
        onClose={() => setEditModal({ open: false, project: null })}
        project={editModal.project}
        onCreate={create}
        onUpdate={update}
        onRemove={remove}
      />
      {closeModal && (
        <ProjectCloseModal
          open
          onClose={() => setCloseModal(null)}
          project={closeModal}
          activeProjects={active}
          onConfirmClose={async (id, reassignments) => {
            const result = await close(id, reassignments)
            if (result.ok && projectId === id) setFilter('projectId', null)
            return result
          }}
        />
      )}
      {closedModal && (
        <ClosedProjectModal
          open
          onClose={() => setClosedModal(null)}
          project={closedModal}
          onReopen={reopen}
        />
      )}
    </div>
  )
}
