'use client'

import { useMemo, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Zap, Bot, Wrench, Plus } from 'lucide-react'
import { useDeckOverview } from '@/features/deck/hooks/useDeckOverview'
import { compactNumber, relativeTime } from '@/features/deck/lib/format'
import { CatalogToolbar } from '@/features/deck/components/library/CatalogToolbar'
import { EmptyCatalog } from '@/features/deck/components/library/EmptyCatalog'
import type { DeckSkillInfo } from '@/features/deck/types'
import type { CustomSkillInput } from '@/features/skills-admin/types'
import { useCapabilitiesParams } from '../../hooks/useCapabilitiesParams'
import { useSkillsFleet } from '@/features/skills-admin/hooks/useSkillsFleet'
import { NewSkillForm } from '@/features/skills-admin/components/NewSkillForm'
import { SkillEditModal } from '@/features/skills-admin/components/SkillEditModal'
import { useAuthContext } from '@/shared/contexts/auth-context'

function SkillCard({ skill, onOpen, delay }: { skill: DeckSkillInfo; onOpen: () => void; delay: number }) {
  const t = useTranslations('deck.library')
  const tHome = useTranslations('deck.home')
  const locale = useLocale()
  const ago = relativeTime(skill.lastInvokedAt, locale)

  return (
    <button
      type="button"
      onClick={onOpen}
      className="deck-card deck-fade-in flex flex-col gap-2 p-4 text-left"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-center gap-2">
        <Zap className="size-4 shrink-0 text-primary" aria-hidden="true" />
        <span className="truncate text-sm font-semibold">{skill.name}</span>
        <span className={`deck-chip ${skill.source === 'custom' ? 'deck-chip-demo' : ''}`}>{tHome(`source.${skill.source}`)}</span>
        <span className="deck-chip">{skill.category}</span>
      </div>
      {skill.description && <p className="line-clamp-2 text-xs text-muted">{skill.description}</p>}
      <div className="mt-auto flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
        <Wrench className="size-3" aria-hidden="true" />
        <span>{t('toolCount', { count: skill.tools.length })}</span>
        <Bot className="ml-2 size-3" aria-hidden="true" />
        <span className="truncate">{skill.usedByAgents.length > 0 ? skill.usedByAgents.join(', ') : t('noAgents')}</span>
        <span className="ml-auto font-medium text-foreground/80">
          {tHome('invocations', { count: compactNumber(skill.invocations, locale) })}
        </span>
        {ago && <span>· {ago}</span>}
      </div>
    </button>
  )
}

export function SkillsTab() {
  const t = useTranslations('deck.library')
  const tHome = useTranslations('deck.home')
  const tCap = useTranslations('capabilities.skills')
  const { role } = useAuthContext()
  const isOwnerAdmin = role === 'owner' || role === 'admin'

  const { overview } = useDeckOverview()
  const { skills: dbCustomSkills, availableTools, availableActions, createSkill, updateSkill, disableSkill } = useSkillsFleet()
  const { params, setParams } = useCapabilitiesParams()
  const [customizeDraft, setCustomizeDraft] = useState<CustomSkillInput | null>(null)

  const shippedAndCustomSkills = useMemo(() => {
    const fromOverview = overview?.inventory?.skills ?? []
    const mergedMap = new Map<string, DeckSkillInfo>()

    for (const sk of fromOverview) {
      mergedMap.set(sk.name, sk)
    }

    for (const custom of dbCustomSkills) {
      if (!custom.is_active) continue
      const existing = mergedMap.get(custom.name) || mergedMap.get(custom.id)
      mergedMap.set(custom.id || custom.name, {
        id: custom.id,
        name: custom.name,
        description: custom.description ?? undefined,
        category: custom.category ?? 'general',
        source: 'custom',
        tools: custom.tools,
        prompt: custom.prompt,
        usedByAgents: existing?.usedByAgents ?? [],
        invocations: existing?.invocations ?? 0,
        lastInvokedAt: existing?.lastInvokedAt ?? null,
      })
    }

    return Array.from(mergedMap.values())
  }, [overview, dbCustomSkills])

  const q = params.get('q') ?? ''
  const src = params.get('src')
  const cat = params.get('cat')
  const sort = params.get('sort') ?? 'usage'
  const item = params.get('item')
  const isCreating = params.get('action') === 'new'

  const customize = (skill: DeckSkillInfo) => {
    const baseId = skill.name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'custom-skill'
    setCustomizeDraft({
      id: `${baseId}-custom`,
      name: `${skill.name} (custom)`,
      description: skill.description ?? '',
      category: skill.category,
      tools: [...skill.tools],
      prompt: skill.prompt,
    })
    setParams({ item: null, action: null })
  }

  const categories = useMemo(() => [...new Set(shippedAndCustomSkills.map((s) => s.category))].sort(), [shippedAndCustomSkills])

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const list = shippedAndCustomSkills.filter((s) => {
      if (src && s.source !== src) return false
      if (cat && s.category !== cat) return false
      if (!needle) return true
      return `${s.name} ${s.description ?? ''} ${s.tools.join(' ')}`.toLowerCase().includes(needle)
    })
    if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name))
    else if (sort === 'recent') list.sort((a, b) => (b.lastInvokedAt ?? '').localeCompare(a.lastInvokedAt ?? ''))
    else list.sort((a, b) => b.invocations - a.invocations)
    return list
  }, [shippedAndCustomSkills, q, src, cat, sort])

  const open = item ? shippedAndCustomSkills.find((s) => (s.id ?? s.name) === item) : undefined

  if (!overview) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="deck-card deck-skeleton h-[130px]" />)}
      </div>
    )
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <p className="text-xs text-muted">{tCap('subtitle') ?? 'Habilidades de la flota para ampliar sus capacidades'}</p>
        {isOwnerAdmin && (
          <button
            type="button"
            onClick={() => setParams({ action: 'new' })}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors shadow-sm shrink-0"
          >
            <Plus size={14} />
            {tCap('newSkill') ?? 'Nueva Habilidad'}
          </button>
        )}
      </div>

      {shippedAndCustomSkills.length === 0 ? <EmptyCatalog message={tHome('topSkillsEmpty')} /> : (
        <>
          <CatalogToolbar
            search={q}
            onSearch={(v) => setParams({ q: v })}
            count={filtered.length}
            groups={[
              {
                id: 'src',
                options: [
                  { id: 'shipped', label: tHome('source.shipped') },
                  { id: 'custom', label: tHome('source.custom') },
                ],
                value: src,
                onChange: (v) => setParams({ src: v }),
              },
              {
                id: 'cat',
                options: categories.map((c) => ({ id: c, label: c })),
                value: cat,
                onChange: (v) => setParams({ cat: v }),
              },
            ]}
            sort={{
              options: [
                { id: 'usage', label: t('sortUsage') },
                { id: 'name', label: t('sortName') },
                { id: 'recent', label: t('sortRecent') },
              ],
              value: sort,
              onChange: (v) => setParams({ sort: v }),
            }}
          />
          {filtered.length === 0 ? (
            <EmptyCatalog message={t('noResults')} />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((skill, i) => (
                <SkillCard key={skill.id ?? skill.name} skill={skill} delay={i * 40} onOpen={() => setParams({ item: skill.id ?? skill.name })} />
              ))}
            </div>
          )}
          {open && (
            <SkillEditModal
              skill={open}
              isOwnerAdmin={isOwnerAdmin}
              availableTools={availableTools}
              availableActions={availableActions}
              existingCategories={categories}
              onUpdate={updateSkill}
              onDisable={disableSkill}
              onCustomize={() => customize(open)}
              onClose={() => setParams({ item: null })}
            />
          )}
          {(isCreating || customizeDraft) && (
            <NewSkillForm
              key={customizeDraft?.id ?? 'new-skill'}
              availableTools={availableTools}
              availableActions={availableActions}
              existingCategories={categories}
              initialValues={customizeDraft ?? undefined}
              onCreate={createSkill}
              onDone={() => {
                setCustomizeDraft(null)
                setParams({ action: null })
              }}
            />
          )}
        </>
      )}
    </div>
  )
}
