'use client'

import { useEffect, useMemo, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { useToast } from '@/shared/components/toast'
import { useCatalog } from '../../data/CatalogProvider'
import { buildBoardModel } from '../../lib/board-model'
import { departmentColorVar } from '../../lib/department-color'
import { useAutonomyParams } from '../../hooks/useAutonomyParams'
import { useAutonomyState, type AutonomyLinkedKind } from '../../hooks/useAutonomyState'
import { useProjects } from '@/features/projects/hooks/useProjects'
import { isReadyToGoLive } from '../../lib/job-readiness'
import { useTourStore } from '@/features/guide/stores/tour-store'
import { DepartmentTabs } from './DepartmentTabs'
import { Headline } from './Headline'
import { Legend } from './Legend'
import { BoardSearch } from './BoardSearch'
import { StageRibbon } from './StageRibbon'
import { LaneRow } from './LaneRow'
import { JobDrawer } from './JobDrawer'

/** Host: department selection, search-dim, accordion state, drawer state —
 * all deep-linkable via ?dept=&job= (PRP 01's useAutonomyParams, reference
 * §5.3). Everything else in board/ is presentational. */
export function BoardView() {
  const t = useTranslations('autonomy.board')
  const locale = useLocale() === 'en' ? 'en' : 'es'
  const catalog = useCatalog()
  const toast = useToast()
  const { dept, job: jobParam, setParams } = useAutonomyParams()
  const departments = useMemo(() => catalog.getDepartments(locale), [catalog, locale])
  // No hardcoded department fallback (autonomy-family-mode PRP 02) — an
  // empty `departments` is a catalog data bug, not a state a business id
  // should paper over. Rendered as an explicit empty state below instead.
  const activeDeptId = dept && departments.some((d) => d.id === dept) ? dept : (departments[0]?.id ?? '')
  const activeDept = departments.find((d) => d.id === activeDeptId)

  const [query, setQuery] = useState('')
  const [openJobId, setOpenJobId] = useState<string | null>(null)
  const { stateByJobId, canEdit, setStatus, setNotes, setLink, clearLink, build } = useAutonomyState()
  // Mounted ONCE here and passed down to JobDrawer as a prop rather than each
  // consumer calling the hook: useProjects opens its own Supabase realtime
  // channel per call, so a second instance in the drawer would mean two live
  // channels whenever it's open (autonomy-task-loop-closure Decision 5).
  const { projects } = useProjects()

  // Reset the accordion when switching departments — an open card from a
  // different board makes no sense once the grid underneath it changes.
  useEffect(() => setOpenJobId(null), [activeDeptId])

  const model = useMemo(() => buildBoardModel(catalog, activeDeptId, locale), [catalog, activeDeptId, locale])

  const dimmedIds = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return null
    const jobs = catalog.getJobsByDepartment(activeDeptId, locale)
    const matching = new Set(
      jobs
        .filter((j) => `${j.name} ${j.what_it_does} ${j.group}`.toLowerCase().includes(q))
        .map((j) => j.id),
    )
    return new Set(jobs.filter((j) => !matching.has(j.id)).map((j) => j.id))
  }, [catalog, query, activeDeptId, locale])

  // Jobs whose project has delivered work with nothing left open — surfaced
  // as a card badge so "which jobs are ready?" is answerable by scanning the
  // board instead of opening every drawer. Threaded down the same way
  // `dimmedIds` already is.
  const readyJobIds = useMemo(() => {
    const ready = new Set<string>()
    for (const [jobId, s] of stateByJobId) {
      if (!s.projectId) continue
      const p = projects.find((x) => x.id === s.projectId)
      if (!p) continue
      if (isReadyToGoLive({ open: p.open_task_count, total: p.total_task_count }, s.status)) {
        ready.add(jobId)
      }
    }
    return ready
  }, [stateByJobId, projects])

  // guided-tour epic PRP 03: the "automate your first job" tour needs ONE
  // real, always-present card to spotlight and to know whether IT already
  // has open work (BuildJobButton renders two different shapes depending on
  // that). The first job the catalog returns for the active department is
  // as good a candidate as any — deterministic, and never empty for a
  // department that has jobs at all. Reuses stateByJobId/projects (already
  // held here for readyJobIds) rather than a second useProjects() call,
  // which autonomy-task-loop-closure deliberately reduced to one realtime
  // channel per view.
  const anchorJobId = catalog.getJobsByDepartment(activeDeptId, locale)[0]?.id ?? null
  const setJobHasOpenWork = useTourStore((s) => s.setJobHasOpenWork)
  useEffect(() => {
    if (!anchorJobId) {
      setJobHasOpenWork(null)
      return
    }
    const anchorState = stateByJobId.get(anchorJobId)
    const anchorProject = anchorState?.projectId ? projects.find((p) => p.id === anchorState.projectId) : null
    setJobHasOpenWork((anchorProject?.open_task_count ?? 0) > 0)
  }, [anchorJobId, stateByJobId, projects, setJobHasOpenWork])

  // Deep link: ?job= restores the drawer, degrading silently if the id is
  // stale (reference §5.3 — a bad bookmark should land on the board).
  const drawerJob = jobParam ? catalog.getJob(jobParam, locale) : undefined
  const drawerDept = drawerJob ? departments.find((d) => d.id === drawerJob.department) : undefined

  function openDrawer(jobId: string) {
    setParams({ job: jobId })
  }
  function closeDrawer() {
    setParams({ job: null })
  }
  function selectDepartment(id: string) {
    setParams({ dept: id === departments[0]?.id ? null : id, job: null })
  }
  function toggleCard(jobId: string) {
    setOpenJobId((prev) => (prev === jobId ? null : jobId))
  }

  async function handleSetStatus(status: Parameters<typeof setStatus>[1], opts?: { selfReported?: boolean }) {
    if (!drawerJob) return
    try {
      await setStatus(drawerJob.id, status, opts)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('updateFailed'))
    }
  }

  async function handleSetNotes(notes: string) {
    if (!drawerJob) return
    try {
      await setNotes(drawerJob.id, notes)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('updateFailed'))
    }
  }

  async function handleSetLink(link: { kind: AutonomyLinkedKind; ref: string; label: string }) {
    if (!drawerJob) return
    try {
      await setLink(drawerJob.id, link)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('updateFailed'))
    }
  }

  async function handleClearLink() {
    if (!drawerJob) return
    try {
      await clearLink(drawerJob.id)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('updateFailed'))
    }
  }

  async function handleBuild(opts: { status?: 'in_development' }) {
    if (!drawerJob) return
    try {
      await build(drawerJob.id, opts)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('updateFailed'))
      throw err
    }
  }

  if (departments.length === 0) {
    return (
      <div className="flex h-full min-h-[320px] items-center justify-center rounded-xl border border-dashed border-border-subtle p-8 text-center text-sm text-muted">
        {t('noDepartments')}
      </div>
    )
  }

  return (
    <div style={{ '--active-dept-color': departmentColorVar(activeDept) } as React.CSSProperties}>
      <div className="flex items-center justify-between gap-3 mb-3">
        <DepartmentTabs activeId={activeDeptId} onSelect={selectDepartment} locale={locale} />
      </div>

      <div className="flex flex-wrap items-start justify-between gap-3 mb-1">
        <Headline departmentId={activeDeptId} locale={locale} />
        <div className="flex items-center gap-3 shrink-0">
          <Legend />
          <BoardSearch value={query} onChange={setQuery} />
        </div>
      </div>

      <StageRibbon locale={locale} />

      {model.lanes.map((lane) => (
        <LaneRow
          key={lane.autonomy}
          lane={lane}
          stateByJobId={stateByJobId}
          openJobId={openJobId}
          onToggle={toggleCard}
          onOpenDrawer={openDrawer}
          locale={locale}
          dimmedIds={dimmedIds}
          readyJobIds={readyJobIds}
          anchorJobId={anchorJobId}
        />
      ))}

      {drawerJob && (
        <JobDrawer
          job={drawerJob}
          department={drawerDept}
          state={stateByJobId.get(drawerJob.id)}
          canEdit={canEdit}
          onClose={closeDrawer}
          onSetStatus={handleSetStatus}
          onSetNotes={handleSetNotes}
          onSetLink={handleSetLink}
          onClearLink={handleClearLink}
          onBuild={handleBuild}
          projects={projects}
        />
      )}
    </div>
  )
}
