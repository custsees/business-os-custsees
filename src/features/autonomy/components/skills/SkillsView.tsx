'use client'

import { useState, useMemo } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { Search, X, Blocks, Filter } from 'lucide-react'
import { getSkills, getDepartments, getSkillDepartment, type Skill, type Department } from '../../data'
import { SkillCard } from './SkillCard'

export function SkillsView() {
  const t = useTranslations('autonomy.skills')
  const rawLocale = useLocale()
  const locale = rawLocale === 'en' ? 'en' : 'es'

  const [searchQuery, setSearchQuery] = useState('')
  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(null)

  const allSkills = useMemo(() => getSkills(locale), [locale])
  const departments = useMemo(() => getDepartments(locale), [locale])

  // Filter skills based on search query and department filter
  const filteredSkills = useMemo(() => {
    return allSkills.filter((skill) => {
      // Department filter
      if (selectedDeptId !== null) {
        const dept = getSkillDepartment(skill.id, locale)
        if (selectedDeptId === 'general') {
          if (dept !== undefined) return false
        } else {
          if (dept?.id !== selectedDeptId) return false
        }
      }

      // Search query filter (matches name, description, requires, or id)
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
  }, [allSkills, selectedDeptId, searchQuery, locale])

  // Group filtered skills by department
  const groupedSkills = useMemo(() => {
    const map = new Map<string | 'general', { dept?: Department; skills: Skill[] }>()

    for (const skill of filteredSkills) {
      const dept = getSkillDepartment(skill.id, locale)
      const key = dept ? dept.id : 'general'

      if (!map.has(key)) {
        map.set(key, { dept, skills: [] })
      }
      map.get(key)!.skills.push(skill)
    }

    return Array.from(map.entries())
  }, [filteredSkills, locale])

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between border-b border-border-subtle pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Blocks className="size-5 text-copper" />
            <h2 className="text-lg font-bold font-serif text-foreground">{t('title')}</h2>
            <span className="rounded-full bg-copper/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-copper border border-copper/20">
              {allSkills.length}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">
            {t('subtitle', { count: filteredSkills.length })}
          </p>
        </div>

        {/* Search Bar */}
        <div className="relative w-full md:w-72">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="w-full rounded-lg border border-border-subtle bg-card/60 py-1.5 pl-9 pr-8 font-sans text-xs text-foreground placeholder:text-muted focus:border-copper focus:outline-none focus:ring-1 focus:ring-copper/40 transition-colors"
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

      {/* Department Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-none">
        <button
          type="button"
          onClick={() => setSelectedDeptId(null)}
          className={`shrink-0 rounded-full px-3 py-1 font-mono text-xs font-medium transition-colors ${
            selectedDeptId === null
              ? 'bg-foreground text-background font-semibold shadow-2xs'
              : 'border border-border-subtle bg-card/40 text-muted hover:border-border hover:text-foreground'
          }`}
        >
          {t('allDepartments')} ({allSkills.length})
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
          );
        })}
      </div>

      {/* Skills Grid Grouped by Department */}
      {filteredSkills.length === 0 ? (
        <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-border-subtle p-8 text-center">
          <Filter className="size-8 text-muted/50 mb-2" />
          <p className="text-sm font-medium text-foreground">{t('noResults')}</p>
          {(searchQuery || selectedDeptId !== null) && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('')
                setSelectedDeptId(null)
              }}
              className="mt-3 rounded-md bg-copper/10 px-3 py-1 text-xs font-mono text-copper hover:bg-copper/20 transition-colors"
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
                  <SkillCard key={skill.id} skill={skill} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
