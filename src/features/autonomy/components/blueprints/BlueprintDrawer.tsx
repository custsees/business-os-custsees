'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTranslations, useLocale } from 'next-intl'
import { X, Sparkles, Layers, Briefcase, Bot, Wrench, Calendar, CheckCircle2, Clock, CircleDashed, ExternalLink, ArrowRight, Radar, UserPlus, Loader2 } from 'lucide-react'
import type { Blueprint } from '../../data'
import { useCatalog } from '../../data/CatalogProvider'
import { useAutonomyState } from '../../hooks/useAutonomyState'
import { useAutonomyParams } from '../../hooks/useAutonomyParams'
import { shouldShowHireButton, type BlueprintCoverageResult } from '../../lib/suggest-blueprint-coverage'
import { BlueprintCoverageBadge } from './BlueprintCoverageBadge'
import { BlueprintEquipmentSection } from './BlueprintEquipmentSection'
import { hireBlueprint } from '@/features/agents-admin/lib/hire-client'
import { useToast } from '@/shared/components/toast'

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

interface BlueprintDrawerProps {
  blueprint: Blueprint
  coverage?: BlueprintCoverageResult
  /** False when fleet inventory couldn't be checked (member session, or
   * daemon offline) — see BlueprintCoverageBadge. */
  hasInventory?: boolean
  /** id -> display name for the Equipment section's "equipped by" list — null for a member session (the source fetch, /api/settings/agents, is owner/admin only). */
  agentNames?: Map<string, string> | null
  onClose: () => void
}

export function BlueprintDrawer({ blueprint, coverage, hasInventory = true, agentNames = null, onClose }: BlueprintDrawerProps) {
  const t = useTranslations('autonomy.blueprints')
  const tDrawer = useTranslations('autonomy.blueprints.drawer')
  const tBoard = useTranslations('autonomy.board')
  const tLinkStats = useTranslations('autonomy.link.stats')
  const rawLocale = useLocale()
  const locale = rawLocale === 'en' ? 'en' : 'es'

  const panelRef = useRef<HTMLDivElement>(null)
  const previouslyFocused = useRef<HTMLElement | null>(null)

  const catalog = useCatalog()
  const { stateByJobId, canEdit } = useAutonomyState()
  const { setParams } = useAutonomyParams()
  const router = useRouter()
  const toast = useToast()
  const dept = catalog.getBlueprintDepartment(blueprint.id, locale)
  const unlockedJobs = catalog.getJobsByBlueprint(blueprint.id, locale)
  const liveJobsCount = unlockedJobs.filter((job) => stateByJobId?.get(job.id)?.status === 'live').length

  const [hiring, setHiring] = useState(false)
  const showHireButton = shouldShowHireButton(canEdit, coverage?.status)

  const handleHire = async () => {
    setHiring(true)
    const result = await hireBlueprint(blueprint.id, catalog.mode)
    setHiring(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    onClose()
    router.push(`/capabilities?tab=agents&item=${result.id}&review=1`)
  }

  useEffect(() => {
    previouslyFocused.current = document.activeElement as HTMLElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    if (panelRef.current) {
      const focusable = panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      if (focusable.length > 0) focusable[0].focus()
    }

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
  }, [onClose, blueprint.id])

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      {/* Backdrop click to close */}
      <div className="absolute inset-0" onClick={onClose} />

      {/* Drawer Panel */}
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={blueprint.name}
        className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-border-subtle bg-background p-6 shadow-2xl overflow-y-auto animate-in slide-in-from-right duration-300 scrollbar-none"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-border-subtle pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {dept ? (
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider shadow-2xs"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${dept.color} 15%, transparent)`,
                    color: dept.color,
                    border: `1px solid color-mix(in srgb, ${dept.color} 30%, transparent)`,
                  }}
                >
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: dept.color }} />
                  {dept.name}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-muted/20 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-muted uppercase tracking-wider">
                  <Layers className="size-3 text-muted" />
                  {t('generalCategory')}
                </span>
              )}
              <span className="font-mono text-xs text-muted opacity-70">{blueprint.id}</span>
            </div>

            <h2 className="font-serif text-xl font-bold text-foreground mt-2">{blueprint.name}</h2>

            {/* F11: a blueprint's sprouted dot on the map used to discard its
                id and land here on an unfiltered catalog with no path back —
                this is that path, though it lands on the map's default sky
                view rather than the exact department/job the user came
                from (the map has no ?dept= deep-link support yet). */}
            <button
              type="button"
              onClick={() => {
                onClose()
                setParams({ view: 'map', blueprint: null, dept: null, job: null })
              }}
              className="inline-flex items-center gap-1 mt-1 font-mono text-[10px] font-medium text-gold hover:underline"
            >
              <Radar className="size-3" />
              {tDrawer('viewOnMap')}
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <BlueprintCoverageBadge
              coverage={coverage}
              hasInventory={hasInventory}
              jobsLive={liveJobsCount}
              jobsTotal={unlockedJobs.length}
            />
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-muted hover:bg-card-hover hover:text-foreground transition-colors"
              aria-label={tDrawer('closeLabel')}
            >
              <X className="size-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="space-y-6 pt-5">
          {/* Description */}
          <section className="space-y-1.5">
            <p className="text-sm text-foreground/90 leading-relaxed font-sans">{blueprint.description}</p>
          </section>

          {/* Hire (agent-blueprint-hiring-flow PRP 03). The data-tour anchor
              wraps the button rather than sitting on it directly (guided-
              tour epic PRP 05) but stays INSIDE showHireButton — a blueprint
              that's already deployed must leave NO anchor in the DOM, so
              the tour's step correctly falls back to its unanchored card
              instead of spotlighting a zero-size wrapper. */}
          {showHireButton && (
            <div data-tour="blueprints.hire">
              <button
                type="button"
                onClick={handleHire}
                disabled={hiring}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-gold/10 border border-gold/30 px-3 py-2 font-mono text-xs font-semibold text-gold hover:bg-gold/20 transition-colors disabled:opacity-50"
              >
                {hiring ? <Loader2 className="size-3.5 animate-spin" /> : <UserPlus className="size-3.5" />}
                {tDrawer('hire')}
              </button>
            </div>
          )}

          {/* Prerequisites & Requirements (requires) */}
          {blueprint.requires && (
            <section className="rounded-xl border border-gold/30 bg-gold/5 p-4 space-y-2">
              <div className="flex items-center gap-2 font-mono text-xs font-semibold text-gold">
                <Sparkles className="size-4 shrink-0" />
                <span>{tDrawer('prerequisitesTitle')}</span>
              </div>
              <p className="text-xs text-foreground/80 font-mono leading-relaxed">{blueprint.requires}</p>
            </section>
          )}

          <BlueprintEquipmentSection
            blueprintId={blueprint.id}
            canEdit={canEdit}
            agentNames={agentNames}
            onNavigateAway={onClose}
          />

          {/* Fleet Fulfillment Links */}
          {coverage && coverage.links.length > 0 && (
            <section className="space-y-3 border-t border-border-subtle pt-4">
              <h3 className="font-serif text-sm font-semibold text-foreground uppercase tracking-wide">
                {tDrawer('fulfillmentTitle')}
              </h3>
              <div className="space-y-2">
                {coverage.links.map((link) => {
                  const capHref =
                    link.kind === 'agent'
                      ? '/capabilities?tab=agents'
                      : link.kind === 'cron'
                        ? '/capabilities?tab=automations'
                        : link.kind === 'skill'
                          ? '/capabilities?tab=skills'
                          : null

                  return (
                    <div
                      key={`${link.kind}:${link.ref}`}
                      className="flex items-center justify-between rounded-lg border border-border-subtle bg-card/60 p-2.5 text-xs transition-colors hover:border-gold/40"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {link.kind === 'agent' && <Bot className="size-4 text-gold shrink-0" />}
                        {link.kind === 'skill' && <Wrench className="size-4 text-emerald-500 shrink-0" />}
                        {link.kind === 'cron' && <Calendar className="size-4 text-amber-500 shrink-0" />}
                        {link.kind === 'job' && <Briefcase className="size-4 text-primary shrink-0" />}
                        <span className="font-semibold text-foreground truncate">{link.label}</span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {link.detail && <span className="font-mono text-[10px] text-muted">{link.detail}</span>}
                        {link.invocations !== undefined && (
                          <span className="font-mono text-[10px] text-muted">
                            {tLinkStats('invocations', { count: link.invocations })}
                          </span>
                        )}
                        {capHref ? (
                          <Link
                            href={capHref}
                            onClick={onClose}
                            className="inline-flex items-center gap-1 rounded-md bg-gold/10 px-2 py-1 font-mono text-[10px] font-medium text-gold hover:bg-gold/20 transition-colors"
                          >
                            <span>{tDrawer('editInCapabilities')}</span>
                            <ExternalLink className="size-3" />
                          </Link>
                        ) : null}
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          {/* Reverse Job Lookup: Unlocks Jobs */}
          <section data-tour="blueprints.drawer-jobs" className="space-y-3 border-t border-border-subtle pt-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-sm font-semibold text-foreground">
                {tDrawer('unlocksJobs', { count: unlockedJobs.length })}
              </h3>
              <span className="font-mono text-xs text-gold font-semibold bg-gold/10 px-2 py-0.5 rounded-full border border-gold/20">
                {unlockedJobs.length}
              </span>
            </div>

            {unlockedJobs.length > 0 && (
              <p className="text-[11px] text-muted/80 italic leading-relaxed">{tDrawer('jobsLiveHint')}</p>
            )}

            {unlockedJobs.length === 0 ? (
              <p className="text-xs text-muted italic bg-card/30 p-3 rounded-lg border border-border-subtle">
                {tDrawer('noJobsUnlocked')}
              </p>
            ) : (
              <div className="space-y-2.5">
                {unlockedJobs.map((job) => {
                  const jobState = stateByJobId?.get(job.id)
                  const jobStatus = jobState?.status ?? 'not_started'

                  const handleOpenJobOnBoard = () => {
                    onClose()
                    setParams({ view: 'board', dept: job.department, job: job.id })
                  }

                  return (
                    <div
                      key={job.id}
                      role="button"
                      tabIndex={0}
                      onClick={handleOpenJobOnBoard}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          handleOpenJobOnBoard()
                        }
                      }}
                      className="group relative flex flex-col justify-between rounded-xl border border-border-subtle bg-card/70 p-3.5 backdrop-blur-sm transition-all hover:border-gold/40 cursor-pointer focus:outline-none focus:ring-2 focus:ring-gold/40"
                    >
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <span className="font-mono text-[10px] font-semibold text-muted uppercase tracking-wider">
                          {tDrawer('autonomyLevel', { level: tBoard(`autonomyLevel.${job.autonomy}`) })} • {job.group}
                        </span>

                        {/* Status Indicator */}
                        {jobStatus === 'live' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-500">
                            <CheckCircle2 className="size-3" />
                            {tBoard('status.live')}
                          </span>
                        )}
                        {jobStatus === 'in_development' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-500">
                            <Clock className="size-3" />
                            {tBoard('status.in_development')}
                          </span>
                        )}
                        {jobStatus === 'not_started' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-muted/10 border border-border-subtle px-2 py-0.5 font-mono text-[10px] font-medium text-muted/70">
                            <CircleDashed className="size-3" />
                            {tBoard('status.not_started')}
                          </span>
                        )}
                      </div>

                      <h4 className="font-serif text-xs font-bold text-foreground group-hover:text-gold transition-colors flex items-center justify-between gap-2">
                        <span>{job.name}</span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono text-gold opacity-0 group-hover:opacity-100 transition-opacity">
                          {tDrawer('openInBoard')}
                          <ArrowRight className="size-3" />
                        </span>
                      </h4>
                      <p className="mt-1 text-[11px] text-muted line-clamp-2">{job.what_it_does}</p>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      </aside>
    </div>,
    document.body
  )
}
