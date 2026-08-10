'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { X, Loader2 } from 'lucide-react'
import { getJobIcon } from '../../lib/icon-registry'
import { departmentColorVar } from '../../lib/department-color'
import type { Job, Department } from '../../data'
import type { AutonomyJobState, AutonomyStatus } from '../../types'
import { AUTONOMY_STATUSES } from '../../types'
import { DrawerLabel } from './DrawerLabel'
import { Ladder } from './Ladder'
import { Pips } from './Pips'
import { LinkPicker } from './LinkPicker'
import { LinkedArtifact } from './LinkedArtifact'
import { BuildJobButton } from './BuildJobButton'
import { isReadyToGoLive } from '../../lib/job-readiness'
import type { ProjectWithCount } from '@/features/projects/hooks/useProjects'
import type { DeckOverview } from '@/features/deck/types'
import type { AutonomyLinkedKind } from '../../hooks/useAutonomyState'

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

interface JobDrawerProps {
  job: Job
  department: Department | undefined
  state: AutonomyJobState | undefined
  canEdit: boolean
  onClose: () => void
  onSetStatus: (status: AutonomyStatus, opts?: { selfReported?: boolean }) => Promise<void> | void
  onSetNotes: (notes: string) => Promise<void> | void
  onSetLink: (link: { kind: AutonomyLinkedKind; ref: string; label: string }) => Promise<void> | void
  onClearLink: () => Promise<void> | void
  onBuild: (opts: { status?: 'in_development' }) => Promise<void>
  /** Passed in rather than fetched here: useProjects opens its own realtime
   * channel per call, and the host view already mounts one
   * (autonomy-task-loop-closure Decision 5). */
  projects: ProjectWithCount[]
}

export function JobDrawer({ job, department, state, canEdit, onClose, onSetStatus, onSetNotes, onSetLink, onClearLink, onBuild, projects }: JobDrawerProps) {
  const t = useTranslations('autonomy.board')
  const tLink = useTranslations('autonomy.link')
  const tLinkStats = useTranslations('autonomy.link.stats')
  const panelRef = useRef<HTMLDivElement>(null)
  const previouslyFocused = useRef<HTMLElement | null>(null)
  const [notesDraft, setNotesDraft] = useState(state?.notes ?? '')
  const [savingNotes, setSavingNotes] = useState(false)
  const [confirmingLive, setConfirmingLive] = useState(false)
  const [isLinking, setIsLinking] = useState(false)
  const [overview, setOverview] = useState<DeckOverview | null>(null)
  const [overviewLoading, setOverviewLoading] = useState(false)
  // Session-scoped only: a dismissal that outlived the drawer would need a
  // schema field to persist, which this epic deliberately does not add.
  const [nudgeDismissed, setNudgeDismissed] = useState(false)

  const linkedProject = state?.projectId ? projects.find(p => p.id === state.projectId) : null

  const isReady = isReadyToGoLive(
    linkedProject ? { open: linkedProject.open_task_count, total: linkedProject.total_task_count } : null,
    state?.status ?? 'not_started',
  )

  useEffect(() => setNotesDraft(state?.notes ?? ''), [state?.notes, job.id])

  useEffect(() => {
    if (!canEdit) return
    if (!state?.linkedRef && !isLinking) return
    let mounted = true
    async function load() {
      setOverviewLoading(true)
      try {
        const res = await fetch('/api/deck/overview')
        if (res.ok && mounted) {
          setOverview(await res.json())
        }
      } catch (e) {
      } finally {
        if (mounted) setOverviewLoading(false)
      }
    }
    void load()
    return () => { mounted = false }
  }, [canEdit, state?.linkedRef, isLinking])

  useEffect(() => {
    previouslyFocused.current = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panelRef.current?.focus()

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose()
        return
      }
      if (e.key !== 'Tab' || !panelRef.current) return
      const focusable = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
      previouslyFocused.current?.focus()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.id])

  const Icon = getJobIcon(job.icon)
  const isAlwaysOn = job.presentation === 'always_on'
  const status = state?.status ?? 'not_started'
  const showStagedSections = !isAlwaysOn
  const showWhyHuman = job.why_it_stays_human.length > 0

  async function handleStatusChange(next: AutonomyStatus) {
    if (next === 'live' && !state?.linkedRef) {
      setConfirmingLive(true)
      return
    }
    await onSetStatus(next)
  }

  async function confirmSelfReportedLive() {
    setConfirmingLive(false)
    await onSetStatus('live', { selfReported: true })
  }

  async function handleNotesBlur() {
    if (notesDraft === (state?.notes ?? '')) return
    setSavingNotes(true)
    try {
      await onSetNotes(notesDraft)
    } finally {
      setSavingNotes(false)
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[110] flex justify-end">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="autonomy-drawer-title"
        className="relative h-full w-full max-w-[420px] bg-card border-l border-border shadow-elevation-lg outline-none flex flex-col overflow-hidden motion-safe:animate-[slide-in-right_0.2s_ease-out]"
      >
        <div className="flex items-start gap-3 p-4 border-b border-border-subtle">
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="icon-btn-ghost size-8 shrink-0"
          >
            <X size={16} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span
                className="flex size-8 shrink-0 items-center justify-center rounded-[9px] border border-border-default"
                style={{ background: 'color-mix(in srgb, ' + departmentColorVar(department) + ' 15%, transparent)' }}
              >
                <Icon size={16} style={{ color: departmentColorVar(department) }} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="text-[11px] uppercase tracking-wide text-muted/70 truncate">{department?.name}</div>
                <h2 id="autonomy-drawer-title" className="text-[19px] font-bold tracking-[-0.02em] text-foreground truncate">
                  {job.name}
                </h2>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="chip text-[11px] font-medium px-2 py-1 rounded-md bg-card-hover text-foreground/80">
                {t(`autonomyLevel.${job.autonomy}`)}
              </span>
              {isAlwaysOn ? (
                <span className="chip text-[11px] font-medium px-2 py-1 rounded-md bg-card-hover text-muted">{t('ongoing')}</span>
              ) : (
                <span className="chip text-[11px] font-medium px-2 py-1 rounded-md bg-card-hover text-muted inline-flex items-center gap-1.5">
                  {job.wave} · {job.stage} <Pips n={job.wave} />
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {showStagedSections && job.replaces && (
            <section className="rounded-lg border border-border-subtle bg-card-hover/60 p-3">
              <DrawerLabel>{t('replaces')}</DrawerLabel>
              <p className="text-xs text-foreground/85 leading-relaxed">{job.replaces}</p>
            </section>
          )}

          <section>
            <DrawerLabel>{t('whatItDoes')}</DrawerLabel>
            <p className="text-xs text-muted/90 leading-relaxed">{job.what_it_does}</p>
          </section>

          {showWhyHuman && (
            <section>
              <DrawerLabel>{t('whyStaysHuman')}</DrawerLabel>
              <p className="text-xs text-muted/90 leading-relaxed">{job.why_it_stays_human}</p>
            </section>
          )}

          {showStagedSections && (
            <section>
              <Ladder ladder={job.ladder} currentRung={job.current_rung} />
            </section>
          )}

          <section data-tour="autonomy.drawer-blueprint">
            <DrawerLabel>
              {isAlwaysOn ? t('blueprintOwnedByPerson') : job.autonomy === 'assisted' ? t('blueprintAssist') : t('blueprintTitle')}
            </DrawerLabel>
            {job.blueprint_name ? (
              <div className="flex flex-wrap gap-1.5">
                <span className="chip text-[11px] font-medium px-2 py-1 rounded-md bg-card-hover text-muted">
                  {job.blueprint_name}
                </span>
              </div>
            ) : (
              <p className="text-xs text-muted/70">{t('personOwnsThis')}</p>
            )}
          </section>

          {showStagedSections && job.tools.length > 0 && (
            <section>
              <DrawerLabel>{t('tools')}</DrawerLabel>
              <div className="flex flex-wrap gap-1.5">
                {job.tools.map((tool) => (
                  <span key={tool} className="chip text-[11px] font-medium px-2 py-1 rounded-md bg-card-hover text-muted">
                    {tool}
                  </span>
                ))}
              </div>
            </section>
          )}

          {showStagedSections && job.how_to_run && (
            <section>
              <DrawerLabel>{t('howToRun')}</DrawerLabel>
              <p className="text-xs text-muted/90 leading-relaxed">{job.how_to_run}</p>
            </section>
          )}

          <section className="rounded-lg border border-border-subtle p-3">
            <DrawerLabel>{t('yourStatus')}</DrawerLabel>
            {canEdit ? (
              <div className="flex flex-wrap gap-1.5">
                {AUTONOMY_STATUSES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void handleStatusChange(s)}
                    aria-pressed={status === s}
                    className={`text-[11px] font-medium px-2.5 py-1.5 rounded-md border transition-colors ${
                      status === s
                        ? 'bg-primary text-white border-primary'
                        : 'border-border-default text-muted hover:text-foreground/85 hover:bg-card-hover'
                    }`}
                  >
                    {t(`status.${s}`)}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-foreground/80">{t(`status.${status}`)}</p>
            )}
            {status === 'live' && state?.selfReported && (
              <p className="mt-2 text-[11px] text-warning">{t('selfReportedHint')}</p>
            )}

            {confirmingLive && (
              <div className="mt-2.5 rounded-md border border-warning/30 bg-warning/5 p-2.5">
                <p className="text-[11px] text-foreground/85">{t('confirmLiveNoLink')}</p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmingLive(false)
                      setIsLinking(true)
                    }}
                    className="text-[11px] font-medium px-2 py-1 rounded-md bg-primary text-white"
                  >
                    {t('linkNow')}
                  </button>
                  <button
                    type="button"
                    onClick={() => void confirmSelfReportedLive()}
                    className="text-[11px] font-medium px-2 py-1 rounded-md text-muted hover:text-foreground/85 border border-border-subtle"
                  >
                    {t('markLiveAnyway')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingLive(false)}
                    className="text-[11px] font-medium px-2 py-1 rounded-md text-muted hover:text-foreground/85"
                  >
                    {t('cancel')}
                  </button>
                </div>
              </div>
            )}
          </section>

          <section>
            <DrawerLabel>{t('yourNotes')}</DrawerLabel>
            {canEdit ? (
              <div className="relative">
                <textarea
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  onBlur={() => void handleNotesBlur()}
                  rows={3}
                  placeholder={t('notesPlaceholder')}
                  className="w-full rounded-lg border border-border-subtle bg-background px-2.5 py-2 text-xs text-foreground placeholder:text-muted/50 focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none"
                />
                {savingNotes && <Loader2 size={12} className="absolute right-2 top-2 animate-spin text-muted" />}
              </div>
            ) : (
              <p className="text-xs text-foreground/80 whitespace-pre-wrap">{state?.notes || t('noNotes')}</p>
            )}
          </section>

          <section data-tour="autonomy.drawer-link">
            <div className="flex items-center justify-between mb-2">
              <DrawerLabel>{t('implementedBy')}</DrawerLabel>
              {canEdit && !isLinking && (
                <button
                  type="button"
                  onClick={() => setIsLinking(true)}
                  className="text-[11px] font-medium text-primary hover:text-primary-hover"
                >
                  {state?.linkedRef ? t('editLink') : t('addLink')}
                </button>
              )}
            </div>
            
            {isLinking ? (
              <LinkPicker
                job={job}
                currentRef={state?.linkedRef ?? null}
                overview={overview}
                loading={overviewLoading}
                onSelect={async (kind, ref, label) => {
                  await onSetLink({ kind, ref, label })
                  setIsLinking(false)
                }}
                onUnlink={async () => {
                  await onClearLink()
                  setIsLinking(false)
                }}
                onCancel={() => setIsLinking(false)}
              />
            ) : state?.linkedRef && state.linkedKind && state.linkedLabel ? (
              <div className="flex flex-col gap-2">
                <Link
                  href={
                    state.linkedKind === 'tool' && overview?.inventory?.customActions?.some((action) => action.id === state.linkedRef)
                      ? '/capabilities?tab=integrations'
                      : state.linkedKind === 'agent'
                      ? '/capabilities?tab=agents'
                      : state.linkedKind === 'cron'
                        ? '/capabilities?tab=automations'
                        : '/capabilities?tab=skills'
                  }
                  className="group flex items-center justify-between p-2 rounded-md border border-border-subtle bg-card-hover/40 hover:bg-card-hover/80 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <LinkedArtifact kind={state.linkedKind} label={state.linkedLabel} />
                  </div>
                  <span className="text-[10px] font-medium text-muted group-hover:text-foreground">
                    {t('viewInLibrary')} →
                  </span>
                </Link>
                {(() => {
                  if (!overview?.inventory) return null
                  const { inventory } = overview
                  let stats = null
                  if (state.linkedKind === 'skill') {
                    const s = inventory.skills.find(x => x.name === state.linkedRef)
                    if (s) stats = tLinkStats('invocations', { count: s.invocations })
                  } else if (state.linkedKind === 'agent') {
                    const a = inventory.agents.find(x => x.id === state.linkedRef)
                    if (a) stats = tLinkStats('sessions', { count: a.sessions })
                  } else if (state.linkedKind === 'cron') {
                    const c = inventory.crons.find(x => x.id === state.linkedRef)
                    if (c) stats = c.lastStatus ? tLinkStats('lastRunStatus', { status: c.lastStatus }) : tLinkStats('neverRun')
                  } else if (state.linkedKind === 'tool') {
                    const action = inventory.customActions?.find(x => x.id === state.linkedRef)
                    if (action) stats = action.isActive ? action.provider : tLink('actionInactive')
                  }
                  return stats ? <div className="text-[10px] text-muted">{stats}</div> : null
                })()}
              </div>
            ) : (
              <p className="text-xs text-muted/60">{t('notLinkedYet')}</p>
            )}
          </section>

          {canEdit && !isAlwaysOn && isReady && !nudgeDismissed && !isLinking && (
            <section className="rounded-lg border border-success/30 bg-success/5 p-3">
              <p className="text-xs font-medium text-foreground/90">
                {t('readyTitle', { count: linkedProject?.total_task_count ?? 0 })}
              </p>
              <p className="mt-0.5 text-[11px] text-muted">{t('readyPrompt')}</p>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsLinking(true)}
                  className="text-[11px] font-medium px-2.5 py-1.5 rounded-md bg-primary text-white hover:bg-primary-hover transition-colors"
                >
                  {t('linkEvidence')}
                </button>
                <button
                  type="button"
                  onClick={() => setNudgeDismissed(true)}
                  className="text-[11px] font-medium px-2.5 py-1.5 rounded-md text-muted hover:text-foreground/85 transition-colors"
                >
                  {t('notYet')}
                </button>
              </div>
            </section>
          )}

          {canEdit && !isAlwaysOn && (
            <section data-tour="autonomy.build-action" className="pt-4 border-t border-border-subtle">
              <BuildJobButton job={job} state={state} project={linkedProject ?? null} onBuild={onBuild} />
              {linkedProject && (
                <div className="mt-3 text-center text-[11px] text-muted">
                  <p>
                    {t('projectStats', { name: linkedProject.name, count: linkedProject.open_task_count ?? 0 })}
                  </p>
                  {/* The button already offers "View N tasks" whenever work is
                      open — only surface the link in the case it doesn't. */}
                  {(linkedProject.open_task_count ?? 0) === 0 && (
                    <Link href={`/board?project=${linkedProject.id}`} className="text-primary hover:underline">
                      {t('viewProject')}
                    </Link>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
