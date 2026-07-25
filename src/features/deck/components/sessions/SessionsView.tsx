'use client'

import { useMemo } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Bot, MessagesSquare, Wrench, PlayCircle, Eye } from 'lucide-react'
import { useDeckParams } from '../../hooks/useDeckParams'
import { relativeTime } from '../../lib/format'
import type { DeckOverview, DeckSessionInfo } from '../../types'
import { CatalogToolbar } from '../library/CatalogToolbar'
import { EmptyCatalog } from '../library/EmptyCatalog'
import { TranscriptSheet } from './TranscriptSheet'

function SessionRow({ session, onOpen, delay }: { session: DeckSessionInfo; onOpen: () => void; delay: number }) {
  const t = useTranslations('deck.sessions')
  const locale = useLocale()
  const ago = relativeTime(session.lastAt, locale)
  return (
    <button
      type="button"
      onClick={onOpen}
      className="deck-card deck-fade-in flex w-full flex-col gap-1.5 p-3.5 text-left"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-center gap-2">
        <MessagesSquare className="size-4 shrink-0 text-primary" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-xs font-medium">{session.summary || session.firstPrompt || t('untitled')}</span>
        {session.resumable ? (
          <span className="deck-chip" style={{ color: 'var(--success)' }}>
            <PlayCircle className="size-3" aria-hidden="true" />
            {t('resumable')}
          </span>
        ) : (
          <span className="deck-chip">
            <Eye className="size-3" aria-hidden="true" />
            {t('viewOnly')}
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
        {session.agentId && (
          <span className="deck-chip">
            <Bot className="size-3" aria-hidden="true" />
            {session.agentId}
          </span>
        )}
        <span>{t('turnCount', { count: session.turns })}</span>
        {session.toolCalls > 0 && (
          <span className="inline-flex items-center gap-0.5">
            <Wrench className="size-3" aria-hidden="true" />
            {session.toolCalls}
          </span>
        )}
        {ago && <span className="ml-auto">{ago}</span>}
      </div>
    </button>
  )
}

export function SessionsView({ overview }: { overview: DeckOverview }) {
  const t = useTranslations('deck.sessions')
  const { params, setParams } = useDeckParams()
  const sessions = useMemo(() => overview.inventory?.sessions ?? [], [overview])

  const q = params.get('q') ?? ''
  const agentFilter = params.get('agent')
  const onlyResumable = params.get('resumable') === '1'
  const sort = params.get('sort') ?? 'recent'
  const item = params.get('item')

  const agents = useMemo(() => [...new Set(sessions.map((s) => s.agentId).filter((a): a is string => !!a))].sort(), [sessions])

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const list = sessions.filter((s) => {
      if (agentFilter && s.agentId !== agentFilter) return false
      if (onlyResumable && !s.resumable) return false
      if (!needle) return true
      return `${s.summary} ${s.firstPrompt}`.toLowerCase().includes(needle)
    })
    if (sort === 'turns') list.sort((a, b) => b.turns - a.turns)
    else list.sort((a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? ''))
    return list
  }, [sessions, q, agentFilter, onlyResumable, sort])

  const open = item ? sessions.find((s) => s.sdkSessionId === item) : undefined

  if (!overview.inventory?.transcriptsAvailable) {
    return <EmptyCatalog message={t('transcriptsUnavailable')} />
  }
  if (sessions.length === 0) return <EmptyCatalog message={t('noSessions')} />

  return (
    <div>
      <CatalogToolbar
        search={q}
        onSearch={(v) => setParams({ q: v })}
        count={filtered.length}
        groups={[
          {
            id: 'agent',
            options: agents.map((a) => ({ id: a, label: a })),
            value: agentFilter,
            onChange: (v) => setParams({ agent: v }),
          },
          {
            id: 'resumable',
            options: [{ id: '1', label: t('resumable') }],
            value: onlyResumable ? '1' : null,
            onChange: (v) => setParams({ resumable: v }),
          },
        ]}
        sort={{
          options: [
            { id: 'recent', label: t('sortRecent') },
            { id: 'turns', label: t('sortTurns') },
          ],
          value: sort,
          onChange: (v) => setParams({ sort: v }),
        }}
      />
      {filtered.length === 0 ? (
        <EmptyCatalog message={t('noResults')} />
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((session, i) => (
            <SessionRow key={session.sdkSessionId} session={session} delay={i * 30} onOpen={() => setParams({ item: session.sdkSessionId })} />
          ))}
        </div>
      )}
      {open && <TranscriptSheet session={open} onClose={() => setParams({ item: null })} />}
    </div>
  )
}
