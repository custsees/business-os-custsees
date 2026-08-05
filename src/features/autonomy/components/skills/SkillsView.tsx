'use client'

import { useState, useEffect, useMemo } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { Search, X, Blocks, Filter, CheckCircle2, Clock, CircleDashed } from 'lucide-react'
import type { Skill, Department } from '../../data'
import { useCatalog } from '../../data/CatalogProvider'
import type { DeckInventory } from '@/features/deck/types'
import { useAutonomyState } from '../../hooks/useAutonomyState'
import { useAutonomyParams } from '../../hooks/useAutonomyParams'
import { matchSkillCoverage, type CoverageStatus, type SkillCoverageResult } from '../../lib/match-skill-coverage'
import { SkillCard } from './SkillCard'
import { SkillDrawer } from './SkillDrawer'

export function SkillsView() {
  const t = useTranslations('autonomy.skills')
  const tCoverage = useTranslations('autonomy.skills.coverage')
  const rawLocale = useLocale()
  const locale = rawLocale === 'en' ? 'en' : 'es'
  const catalog = useCatalog()

  const [searchQuery, setSearchQuery] = useState('')
  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(null)
  const [selectedStatus, setSelectedStatus] = useState<CoverageStatus | null>(null)
  // Driven by ?skill= (F11) rather than local state, so a sprouted skill dot
  // on the map (JobNodeMap -> FanView) has a URL to link to, and so the
  // drawer survives a reload/back-navigation the way ?job= already does on
  // the board.
  const { skill: skillParam, setParams } = useAutonomyParams()
  const selectedSkill = skillParam ? (catalog.getSkill(skillParam, locale) ?? null) : null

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
  // one) is not evidence a skill is unfulfilled — just that fleet coverage
  // couldn't be checked. SkillCoverageBadge needs this distinction so it
  // doesn't render a confident "Unfulfilled" for data it never saw.
  const hasInventory = inventory !== null

  const allSkills = useMemo(() => catalog.getSkills(locale), [catalog, locale])
  const departments = useMemo(() => catalog.getDepartments(locale), [catalog, locale])

  // Precompute coverage matching for all skills
  const coverageMap = useMemo(() => {
    const map = new Map<string, SkillCoverageResult>()
    for (const skill of allSkills) {
      map.set(skill.id, matchSkillCoverage(catalog, skill, inventory, stateByJobId))
    }
    return map
  }, [catalog, allSkills, inventory, stateByJobId])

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

  // Filter skills based on search query, department, and coverage status
  const filteredSkills = useMemo(() => {
    return allSkills.filter((skill) => {
      // Coverage status filter
      if (selectedStatus !== null) {
        const cov = coverageMap.get(skill.id)
        if (cov?.status !== selectedStatus) return false
      }

      // Department filter
      if (selectedDeptId !== null) {
        const dept = catalog.getSkillDepartment(skill.id, locale)
        if (selectedDeptId === 'general') {
          if (dept !== undefined) return false
        } else {
          if (dept?.id !== selectedDeptId) return false
        }
      }

      // Search query filter
      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase().trim()
        const nameMatch = skill.name.toLowerCase().includes(q)
        const descMatch = skill.description.toLowerCase().includes(q)
        const reqMatch = skill.requires.toLowerCase().includes(q)
        const idMatch = skill.id.toLowerCase().includes(q)
        return nameMatch || descMatch || reqMatch || idMatch
      }

      return true
    })
  }, [catalog, allSkills, coverageMap, selectedStatus, selectedDeptId, searchQuery, locale])

  // Group filtered skills by department
  const groupedSkills = useMemo(() => {
    const map = new Map<string | 'general', { dept?: Department; skills: Skill[] }>()

    for (const skill of filteredSkills) {
      const dept = catalog.getSkillDepartment(skill.id, locale)
      const key = dept ? dept.id : 'general'

      if (!map.has(key)) {
        map.set(key, { dept, skills: [] })
      }
      map.get(key)!.skills.push(skill)
    }

    return Array.from(map.entries())
  }, [catalog, filteredSkills, locale])

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between border-b border-border-subtle pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Blocks className="size-5 text-gold" />
            <h2 className="text-lg font-bold font-serif text-foreground">{t('title')}</h2>
            <span className="rounded-full bg-gold/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-gold border border-gold/20">
              {allSkills.length}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">
            {t('subtitle', { count: filteredSkills.length })}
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
            {tCoverage('allStatus')} ({allSkills.length})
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
            {tCoverage('filterDeployed', { count: statusCounts.deployed })}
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
            {tCoverage('filterPlanned', { count: statusCounts.planned })}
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
            {tCoverage('filterUnfulfilled', { count: statusCounts.unfulfilled })}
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

      {/* Skills Grid Grouped by Department */}
      {filteredSkills.length === 0 ? (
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
        <div className="space-y-8">
          {groupedSkills.map(([key, group]) => (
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
                  ({group.skills.length})
                </span>
              </div>

              {/* Grid of Skill Cards */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {group.skills.map((skill) => (
                  <SkillCard
                    key={skill.id}
                    skill={skill}
                    coverage={coverageMap.get(skill.id)}
                    hasInventory={hasInventory}
                    onClick={() => setParams({ skill: skill.id })}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Skill Detail Drawer */}
      {selectedSkill && (
        <SkillDrawer
          skill={selectedSkill}
          coverage={coverageMap.get(selectedSkill.id)}
          hasInventory={hasInventory}
          onClose={() => setParams({ skill: null })}
        />
      )}
    </div>
  )
}
