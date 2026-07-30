'use client'

import { useMemo } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Zap, Bot, Wrench } from 'lucide-react'
import { Modal } from '@/shared/components/Modal'
import { useDeckOverview } from '@/features/deck/hooks/useDeckOverview'
import { compactNumber, relativeTime } from '@/features/deck/lib/format'
import { CatalogToolbar } from '@/features/deck/components/library/CatalogToolbar'
import { EmptyCatalog } from '@/features/deck/components/library/EmptyCatalog'
import type { DeckSkillInfo } from '@/features/deck/types'
import { useCapabilitiesParams } from '../../hooks/useCapabilitiesParams'

/**
 * Skills tab (PRP 25, phase 4) — moved from `/deck`'s Library group. Same
 * data source (`/api/deck/overview` → daemon `GET /deck/inventory`), same
 * card/detail-modal shape; only the URL param plumbing changed (writes to
 * `/capabilities?tab=skills&...` instead of `/deck?...`).
 *
 * Still READ ONLY, and says so: skills are files on the daemon's disk
 * (`daemon/skills/<name>/{skill.json,SKILL.md}`), no write path exists, and
 * this PRP doesn't build one. A catalog with no edit button and no
 * explanation reads as a broken feature — the note fixes that.
 */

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

function SkillDetailModal({ skill, onClose }: { skill: DeckSkillInfo; onClose: () => void }) {
  const t = useTranslations('deck.library')
  const tHome = useTranslations('deck.home')
  const locale = useLocale()
  return (
    <Modal open onClose={onClose} title={skill.name}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={`deck-chip ${skill.source === 'custom' ? 'deck-chip-demo' : ''}`}>{tHome(`source.${skill.source}`)}</span>
        <span className="deck-chip">{skill.category}</span>
        <span className="ml-auto text-[11px] text-muted">
          {tHome('invocations', { count: compactNumber(skill.invocations, locale) })}
          {skill.lastInvokedAt ? ` · ${relativeTime(skill.lastInvokedAt, locale)}` : ''}
        </span>
      </div>
      {skill.description && <p className="text-xs text-muted">{skill.description}</p>}
      <div>
        <h3 className="deck-card-title mb-1">{t('toolsGranted')}</h3>
        <div className="flex flex-wrap gap-1">
          {skill.tools.length === 0 && <span className="text-xs text-muted">{t('noTools')}</span>}
          {skill.tools.map((tool) => (
            <span key={tool} className="deck-chip">{tool}</span>
          ))}
        </div>
      </div>
      <div>
        <h3 className="deck-card-title mb-1">{t('usedBy')}</h3>
        <div className="flex flex-wrap gap-1">
          {skill.usedByAgents.length === 0 && <span className="text-xs text-muted">{t('noAgents')}</span>}
          {skill.usedByAgents.map((agent) => (
            <span key={agent} className="deck-chip">{agent}</span>
          ))}
        </div>
      </div>
      {skill.prompt && (
        <div>
          <h3 className="deck-card-title mb-1">{t('skillGuide')}</h3>
          <div className="cerebro-md max-h-72 overflow-y-auto rounded-lg border border-border-subtle bg-card-hover/50 p-3 text-xs">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{skill.prompt}</ReactMarkdown>
          </div>
        </div>
      )}
    </Modal>
  )
}

export function SkillsTab() {
  const t = useTranslations('deck.library')
  const tHome = useTranslations('deck.home')
  const tCap = useTranslations('capabilities.skills')
  const { overview } = useDeckOverview()
  const { params, setParams } = useCapabilitiesParams()
  const skills = useMemo(() => overview?.inventory?.skills ?? [], [overview])

  const q = params.get('q') ?? ''
  const src = params.get('src')
  const cat = params.get('cat')
  const sort = params.get('sort') ?? 'usage'
  const item = params.get('item')

  const categories = useMemo(() => [...new Set(skills.map((s) => s.category))].sort(), [skills])

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const list = skills.filter((s) => {
      if (src && s.source !== src) return false
      if (cat && s.category !== cat) return false
      if (!needle) return true
      return `${s.name} ${s.description ?? ''} ${s.tools.join(' ')}`.toLowerCase().includes(needle)
    })
    if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name))
    else if (sort === 'recent') list.sort((a, b) => (b.lastInvokedAt ?? '').localeCompare(a.lastInvokedAt ?? ''))
    else list.sort((a, b) => b.invocations - a.invocations)
    return list
  }, [skills, q, src, cat, sort])

  const open = item ? skills.find((s) => s.name === item) : undefined

  if (!overview) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="deck-card deck-skeleton h-[130px]" />)}
      </div>
    )
  }

  return (
    <div>
      <p className="text-xs text-muted mb-3">{tCap('readOnlyNote')}</p>
      {skills.length === 0 ? <EmptyCatalog message={tHome('topSkillsEmpty')} /> : (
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
                <SkillCard key={skill.name} skill={skill} delay={i * 40} onOpen={() => setParams({ item: skill.name })} />
              ))}
            </div>
          )}
          {open && <SkillDetailModal skill={open} onClose={() => setParams({ item: null })} />}
        </>
      )}
    </div>
  )
}
