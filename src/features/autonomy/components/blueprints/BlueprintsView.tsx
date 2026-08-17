'use client'

import { useState, useEffect, useMemo } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { Search, X, Blocks, Filter, CheckCircle2, Clock, CircleDashed } from 'lucide-react'
import type { Blueprint, Department } from '../../data'
import { useCatalog } from '../../data/CatalogProvider'
import type { DeckInventory } from '@/features/deck/types'
import { useAutonomyState } from '../../hooks/useAutonomyState'
import { useAutonomyParams } from '../../hooks/useAutonomyParams'
import { suggestBlueprintCoverage, computeHiringReport, type CoverageStatus, type BlueprintCoverageResult } from '../../lib/suggest-blueprint-coverage'
import { BlueprintCard } from './BlueprintCard'
import { BlueprintDrawer } from './BlueprintDrawer'

export function BlueprintsView() {
  const t = useTranslations('autonomy.blueprints')
  const tCoverage = useTranslations('autonomy.blueprints.coverage')
  const rawLocale = useLocale()
  const locale = rawLocale === 'en' ? 'en' : 'es'
  const catalog = useCatalog()

  const [searchQuery, setSearchQuery] = useState('')
  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(null)
  const [selectedStatus, setSelectedStatus] = useState<CoverageStatus | null>(null)
  // Driven by ?blueprint= (F11) rather than local state, so a sprouted
  // blueprint dot on the map (JobNodeMap -> FanView) has a URL to link to,
  // and so the drawer survives a reload/back-navigation the way ?job=
  // already does on the board.
  const { blueprint: blueprintParam, setParams } = useAutonomyParams()
  const selectedBlueprint = blueprintParam ? (catalog.getBlueprint(blueprintParam, locale) ?? null) : null

  const { stateByJobId, canEdit } = useAutonomyState()

  // Fleet inventory is owner/admin-only data (/api/deck/overview 403s for a
  // member — see requireDeckAccess). Fetched locally, not through
  // useDeckOverview()/the shared deck-store: that hook fetches
  // unconditionally as a side effect of being called at all (its own
  // useEffect has no role check), before any guard on how the *result* is
  // used could stop it, and it writes into a store /deck itself doesn't
  // gate. CoverageView's own local-fetch-behind-canEdit is the precedent.
  const [inventory, setInventory] = useState<DeckInventory | null>(null)
  useEffect(() => {
    if (!canEdit) return
    let mounted = true
    async function load() {
      try {
        const res = await fetch('/api/deck/overview')
        if (res.ok && mounted) {
          const data = await res.json()
          setInventory(data.inventory ?? null)
        }
      } catch {
        // Coverage degrades to job-derived only; not fatal.
      }
    }
    void load()
    return () => { mounted = false }
  }, [canEdit])
  // Absent inventory (member session, or daemon offline for an owner/admin
  // one) is not evidence a blueprint is unfulfilled — just that fleet
  // coverage couldn't be checked. BlueprintCoverageBadge needs this
  // distinction so it doesn't render a confident "Unfulfilled" for data it
  // never saw.
  const hasInventory = inventory !== null

  // Explicit Blueprint->Agent declarations (agent-blueprint-taxonomy PRP 03)
  // — a separate fetch from the fleet inventory above: DeckInventory (the
  // daemon's own view) has no reason to carry blueprint_ids, it's a pure
  // app-side coverage concern. Same owner/admin-only gate and local-fetch-
  // behind-canEdit pattern as the inventory fetch above.
  const [agentBlueprintIds, setAgentBlueprintIds] = useState<Map<string, { name: string; blueprintIds: string[]; isActive: boolean }> | null>(null)
  // Every agent's id -> name, not just ones with blueprintIds — the
  // Equipment section's "equipped by" list (dapta-mcp-integration PRP 06)
  // needs to name ANY granted agent, regardless of whether it declares a
  // blueprint. Built from this same owner/admin-only fetch rather than a
  // second request.
  const [agentNames, setAgentNames] = useState<Map<string, string> | null>(null)
  useEffect(() => {
    if (!canEdit) return
    let mounted = true
    async function load() {
      try {
        const res = await fetch('/api/settings/agents')
        if (res.ok && mounted) {
          const data = await res.json()
          const map = new Map<string, { name: string; blueprintIds: string[]; isActive: boolean }>()
          const names = new Map<string, string>()
          for (const agent of data.agents ?? []) {
            names.set(agent.id, agent.name)
            if (agent.blueprintIds && agent.blueprintIds.length > 0) {
              map.set(agent.id, { name: agent.name, blueprintIds: agent.blueprintIds, isActive: agent.isActive })
            }
          }
          setAgentBlueprintIds(map)
          setAgentNames(names)
        }
      } catch {
        // Coverage degrades to job-derived + fuzzy-suggested only; not fatal.
      }
    }
    void load()
    return () => { mounted = false }
  }, [canEdit])

  const allBlueprints = useMemo(() => catalog.getBlueprints(locale), [catalog, locale])
  const departments = useMemo(() => catalog.getDepartments(locale), [catalog, locale])

  // guided-tour epic PRP 05: the "hire a blueprint" tour needs ONE real,
  // stable card to spotlight — same anchorJobId pattern BoardView (PRP 03)
  // established. The first blueprint the catalog returns, unfiltered, so
  // it's still the anchor regardless of whatever search/department/status
  // filter the user later touches.
  const anchorBlueprintId = allBlueprints[0]?.id ?? null

  // Precompute coverage matching for all blueprints
  const coverageMap = useMemo(() => {
    const map = new Map<string, BlueprintCoverageResult>()
    for (const blueprint of allBlueprints) {
      map.set(blueprint.id, suggestBlueprintCoverage(catalog, blueprint, inventory, stateByJobId, agentBlueprintIds))
    }
    return map
  }, [catalog, allBlueprints, inventory, stateByJobId, agentBlueprintIds])

  // agent-blueprint-hiring-flow PRP 04 — the per-department hiring report
  // docs/AGENT-TAXONOMY.md §4 describes. Sorted by department name so it
  // reads in the same order as the department filter pills below.
  const hiringReport = useMemo(
    () => computeHiringReport(catalog, locale, coverageMap).sort((a, b) => (a.departmentName ?? '').localeCompare(b.departmentName ?? '')),
    [catalog, locale, coverageMap],
  )
  const hiringReportTotal = useMemo(
    () => hiringReport.reduce(
      (acc, d) => ({ total: acc.total + d.total, filled: acc.filled + d.filled, inProgress: acc.inProgress + d.inProgress, open: acc.open + d.open }),
      { total: 0, filled: 0, inProgress: 0, open: 0 },
    ),
    [hiringReport],
  )

  // Calculate status counts
  const statusCounts = useMemo(() => {
    let deployed = 0
    let planned = 0
    let unfulfilled = 0
    for (const cov of coverageMap.values()) {
      if (cov.status === 'deployed') deployed++
      else if (cov.status === 'planned') planned++
      else unfulfilled++
    }
    return { deployed, planned, unfulfilled }
  }, [coverageMap])

  // Filter blueprints based on search query, department, and coverage status
  const filteredBlueprints = useMemo(() => {
    return allBlueprints.filter((blueprint) => {
      // Coverage status filter
      if (selectedStatus !== null) {
        const cov = coverageMap.get(blueprint.id)
        if (cov?.status !== selectedStatus) return false
      }

      // Department filter
      if (selectedDeptId !== null) {
        const dept = catalog.getBlueprintDepartment(blueprint.id, locale)
        if (selectedDeptId === 'general') {
          if (dept !== undefined) return false
        } else {
          if (dept?.id !== selectedDeptId) return false
        }
      }

      // Search query filter
      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase().trim()
        const nameMatch = blueprint.name.toLowerCase().includes(q)
        const descMatch = blueprint.description.toLowerCase().includes(q)
        const reqMatch = blueprint.requires.toLowerCase().includes(q)
        const idMatch = blueprint.id.toLowerCase().includes(q)
        return nameMatch || descMatch || reqMatch || idMatch
      }

      return true
    })
  }, [catalog, allBlueprints, coverageMap, selectedStatus, selectedDeptId, searchQuery, locale])

  // Group filtered blueprints by department
  const groupedBlueprints = useMemo(() => {
    const map = new Map<string | 'general', { dept?: Department; blueprints: Blueprint[] }>()

    for (const blueprint of filteredBlueprints) {
      const dept = catalog.getBlueprintDepartment(blueprint.id, locale)
      const key = dept ? dept.id : 'general'

      if (!map.has(key)) {
        map.set(key, { dept, blueprints: [] })
      }
      map.get(key)!.blueprints.push(blueprint)
    }

    return Array.from(map.entries())
  }, [catalog, filteredBlueprints, locale])

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between border-b border-border-subtle pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Blocks className="size-5 text-gold" />
            <h2 className="text-lg font-bold font-serif text-foreground">{t('title')}</h2>
            <span className="rounded-full bg-gold/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-gold border border-gold/20">
              {allBlueprints.length}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">
            {t('subtitle', { count: filteredBlueprints.length })}
          </p>
          {!canEdit && (
            <p className="mt-1 text-xs text-muted/70 italic">{t('memberHint')}</p>
          )}
        </div>

        {/* Search Bar */}
        <div className="relative w-full md:w-72">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="w-full rounded-lg border border-border-subtle bg-card/60 py-1.5 pl-9 pr-8 font-sans text-xs text-foreground placeholder:text-muted focus:border-gold focus:outline-none focus:ring-1 focus:ring-gold/40 transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Hiring Report (agent-blueprint-hiring-flow PRP 04) — per-department
          filled/in-progress/open, matching docs/AGENT-TAXONOMY.md §4's own
          worked example ("Back office: 11 positions. 2 filled, 3 in
          progress, 6 open."). */}
      {hiringReport.length > 0 && (
        <section className="solid-card p-4 space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted/70">{tCoverage('reportTitle')}</h3>
          <p className="text-xs text-foreground/85">
            <span className="font-semibold">{t('allDepartments')}</span>
            {': '}
            {tCoverage('reportLine', {
              total: hiringReportTotal.total,
              filled: hiringReportTotal.filled,
              inProgress: hiringReportTotal.inProgress,
              open: hiringReportTotal.open,
            })}
          </p>
          <ul className="space-y-1">
            {hiringReport.map((dept) => (
              <li key={dept.departmentId} className="flex items-center justify-between gap-2 text-[11px] text-muted/85">
                <span className="truncate">{dept.departmentName ?? t('generalCategory')}</span>
                <span className="shrink-0 font-mono">
                  {tCoverage('reportLine', { total: dept.total, filled: dept.filled, inProgress: dept.inProgress, open: dept.open })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Filter Rows: Coverage Status & Department Filter Pills */}
      <div className="space-y-2.5">
        {/* Coverage Status Filters */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          <button
            type="button"
            onClick={() => setSelectedStatus(null)}
            className={`shrink-0 rounded-full px-3 py-1 font-mono text-xs transition-colors ${
              selectedStatus === null
                ? 'bg-foreground text-background font-semibold shadow-2xs'
                : 'border border-border-subtle bg-card/40 text-muted hover:border-border hover:text-foreground'
            }`}
          >
            {tCoverage('allStatus')} ({allBlueprints.length})
          </button>

          <button
            type="button"
            onClick={() => setSelectedStatus(selectedStatus === 'deployed' ? null : 'deployed')}
            className={`shrink-0 flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-xs transition-colors ${
              selectedStatus === 'deployed'
                ? 'border border-emerald-500/40 bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-semibold shadow-2xs'
                : 'border border-border-subtle bg-card/40 text-muted hover:border-emerald-500/40 hover:text-emerald-500'
            }`}
          >
            <CheckCircle2 className="size-3 text-emerald-500" />
            {tCoverage('filterFilled', { count: statusCounts.deployed })}
          </button>

          <button
            type="button"
            onClick={() => setSelectedStatus(selectedStatus === 'planned' ? null : 'planned')}
            className={`shrink-0 flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-xs transition-colors ${
              selectedStatus === 'planned'
                ? 'border border-amber-500/40 bg-amber-500/20 text-amber-600 dark:text-amber-400 font-semibold shadow-2xs'
                : 'border border-border-subtle bg-card/40 text-muted hover:border-amber-500/40 hover:text-amber-500'
            }`}
          >
            <Clock className="size-3 text-amber-500" />
            {tCoverage('filterInProgress', { count: statusCounts.planned })}
          </button>

          <button
            type="button"
            onClick={() => setSelectedStatus(selectedStatus === 'unfulfilled' ? null : 'unfulfilled')}
            className={`shrink-0 flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-xs transition-colors ${
              selectedStatus === 'unfulfilled'
                ? 'border border-border bg-muted/30 text-foreground font-semibold shadow-2xs'
                : 'border border-border-subtle bg-card/40 text-muted hover:border-border hover:text-foreground'
            }`}
          >
            <CircleDashed className="size-3 text-muted/60" />
            {tCoverage('filterOpen', { count: statusCounts.unfulfilled })}
          </button>
        </div>

        {/* Department Filters */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          <button
            type="button"
            onClick={() => setSelectedDeptId(null)}
            className={`shrink-0 rounded-full px-3 py-1 font-mono text-xs transition-colors ${
              selectedDeptId === null
                ? 'bg-foreground/80 text-background font-semibold shadow-2xs'
                : 'border border-border-subtle bg-card/40 text-muted hover:border-border hover:text-foreground'
            }`}
          >
            {t('allDepartments')}
          </button>

          {departments.map((dept) => {
            const isSelected = selectedDeptId === dept.id
            return (
              <button
                key={dept.id}
                type="button"
                onClick={() => setSelectedDeptId(isSelected ? null : dept.id)}
                className={`shrink-0 flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-xs transition-colors ${
                  isSelected
                    ? 'text-white shadow-2xs font-semibold'
                    : 'border border-border-subtle bg-card/40 text-muted hover:border-border hover:text-foreground'
                }`}
                style={
                  isSelected
                    ? { backgroundColor: dept.color }
                    : undefined
                }
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: dept.color }}
                />
                {dept.name}
              </button>
            )
          })}
        </div>
      </div>

      {/* Blueprints Grid Grouped by Department */}
      {filteredBlueprints.length === 0 ? (
        <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-border-subtle p-8 text-center">
          <Filter className="size-8 text-muted/50 mb-2" />
          <p className="text-sm font-medium text-foreground">{t('noResults')}</p>
          {(searchQuery || selectedDeptId !== null || selectedStatus !== null) && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('')
                setSelectedDeptId(null)
                setSelectedStatus(null)
              }}
              className="mt-3 rounded-md bg-gold/10 px-3 py-1 text-xs font-mono text-gold hover:bg-gold/20 transition-colors"
            >
              {t('allDepartments')}
            </button>
          )}
        </div>
      ) : (
        <div data-tour="blueprints.grid" className="space-y-8">
          {groupedBlueprints.map(([key, group]) => (
            <section key={key} className="space-y-3">
              {/* Group Header */}
              <div className="flex items-center gap-2 border-b border-border-subtle/60 pb-1.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: group.dept?.color ?? '#888' }}
                />
                <h3 className="font-serif text-sm font-semibold text-foreground tracking-wide">
                  {group.dept ? group.dept.name : t('generalCategory')}
                </h3>
                <span className="font-mono text-xs text-muted">
                  ({group.blueprints.length})
                </span>
              </div>

              {/* Grid of Blueprint Cards */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {group.blueprints.map((blueprint) => (
                  <BlueprintCard
                    key={blueprint.id}
                    blueprint={blueprint}
                    coverage={coverageMap.get(blueprint.id)}
                    hasInventory={hasInventory}
                    onClick={() => setParams({ blueprint: blueprint.id })}
                    isTourAnchor={blueprint.id === anchorBlueprintId}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Blueprint Detail Drawer */}
      {selectedBlueprint && (
        <BlueprintDrawer
          blueprint={selectedBlueprint}
          coverage={coverageMap.get(selectedBlueprint.id)}
          hasInventory={hasInventory}
          agentNames={agentNames}
          onClose={() => setParams({ blueprint: null })}
        />
      )}
    </div>
  )
}
