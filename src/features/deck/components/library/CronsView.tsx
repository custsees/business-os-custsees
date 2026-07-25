'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Clock3, Bot, ExternalLink, PauseCircle, PlayCircle, Loader2 } from 'lucide-react'
import { Modal } from '@/shared/components/Modal'
import { useDeckParams } from '../../hooks/useDeckParams'
import { relativeTime } from '../../lib/format'
import type { DeckCronInfo, DeckOverview } from '../../types'
import { CatalogToolbar } from './CatalogToolbar'
import { EmptyCatalog } from './EmptyCatalog'

function StatusChip({ cron }: { cron: DeckCronInfo }) {
  const t = useTranslations('deck.library')
  if (cron.status === 'running') {
    return (
      <span className="deck-chip deck-chip-demo">
        <Loader2 className="size-3 animate-spin" aria-hidden="true" />
        {t('statusRunning')}
      </span>
    )
  }
  if (cron.status === 'paused') {
    return (
      <span className="deck-chip">
        <PauseCircle className="size-3" aria-hidden="true" />
        {t('statusPaused')}
      </span>
    )
  }
  return (
    <span className="deck-chip" style={{ color: 'var(--success)' }}>
      <PlayCircle className="size-3" aria-hidden="true" />
      {t('statusActive')}
    </span>
  )
}

function LastStatusChip({ lastStatus }: { lastStatus: DeckCronInfo['lastStatus'] }) {
  const t = useTranslations('deck.library')
  if (!lastStatus) return null
  return (
    <span className={`deck-chip ${lastStatus === 'error' ? 'deck-chip-warn' : ''}`} style={lastStatus === 'ok' ? { color: 'var(--success)' } : undefined}>
      {t(lastStatus === 'ok' ? 'lastRunOk' : 'lastRunError')}
    </span>
  )
}

function CronCard({ cron, onOpen, delay }: { cron: DeckCronInfo; onOpen: () => void; delay: number }) {
  const t = useTranslations('deck.library')
  const locale = useLocale()
  const lastAgo = relativeTime(cron.lastRun, locale)
  const nextIn = relativeTime(cron.nextRun, locale)
  return (
    <button
      type="button"
      onClick={onOpen}
      className="deck-card deck-fade-in flex flex-col gap-2 p-4 text-left"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-center gap-2">
        <Clock3 className="size-4 shrink-0 text-primary" aria-hidden="true" />
        <span className="truncate text-sm font-semibold">{cron.label ?? cron.id}</span>
        <StatusChip cron={cron} />
        <LastStatusChip lastStatus={cron.lastStatus} />
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
        <code className="deck-chip font-mono normal-case">{cron.schedule}</code>
        {cron.agentId && (
          <span className="deck-chip">
            <Bot className="size-3" aria-hidden="true" />
            {cron.agentId}
          </span>
        )}
      </div>
      {cron.lastResultPreview && <p className="line-clamp-2 text-xs text-muted">{cron.lastResultPreview}</p>}
      <div className="mt-auto flex items-center gap-2 text-[11px] text-muted">
        {lastAgo && <span>{t('lastRun', { ago: lastAgo })}</span>}
        {nextIn && cron.status !== 'paused' && <span className="ml-auto">{t('nextRun', { in: nextIn })}</span>}
      </div>
    </button>
  )
}

function CronDetailModal({ cron, onClose }: { cron: DeckCronInfo; onClose: () => void }) {
  const t = useTranslations('deck.library')
  const locale = useLocale()
  const lastAgo = relativeTime(cron.lastRun, locale)
  const nextIn = relativeTime(cron.nextRun, locale)
  return (
    <Modal
      open
      onClose={onClose}
      title={cron.label ?? cron.id}
      footer={
        <Link href="/ops?view=cron" className="deck-chip-btn deck-chip-btn-active inline-flex" onClick={onClose}>
          <ExternalLink className="size-3.5" aria-hidden="true" />
          {t('manageInOps')}
        </Link>
      }
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="deck-chip">{cron.id}</span>
        <code className="deck-chip font-mono normal-case">{cron.schedule}</code>
        {cron.agentId && <span className="deck-chip">{cron.agentId}</span>}
        <StatusChip cron={cron} />
        <LastStatusChip lastStatus={cron.lastStatus} />
      </div>
      <div className="space-y-1 text-[11px] text-muted">
        {lastAgo && <p>{t('lastRun', { ago: lastAgo })}</p>}
        {nextIn && cron.status !== 'paused' && <p>{t('nextRun', { in: nextIn })}</p>}
      </div>
      <div>
        <h3 className="deck-card-title mb-1">{t('cronPrompt')}</h3>
        <p className="max-h-32 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border-subtle bg-card-hover/50 p-3 text-xs text-foreground/80">
          {cron.prompt}
        </p>
      </div>
      {cron.lastResult && (
        <div>
          <h3 className="deck-card-title mb-1">{t('lastResult')}</h3>
          <div className="cerebro-md max-h-72 overflow-y-auto rounded-lg border border-border-subtle bg-card-hover/50 p-3 text-xs">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{cron.lastResult}</ReactMarkdown>
          </div>
        </div>
      )}
    </Modal>
  )
}

export function CronsView({ overview }: { overview: DeckOverview }) {
  const t = useTranslations('deck.library')
  const { params, setParams } = useDeckParams()
  const crons = useMemo(() => overview.inventory?.crons ?? [], [overview])

  const q = params.get('q') ?? ''
  const status = params.get('st')
  const sort = params.get('sort') ?? 'recent'
  const item = params.get('item')

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const list = crons.filter((c) => {
      if (status && c.status !== status) return false
      if (!needle) return true
      return `${c.id} ${c.label ?? ''} ${c.agentId ?? ''} ${c.prompt}`.toLowerCase().includes(needle)
    })
    if (sort === 'name') list.sort((a, b) => (a.label ?? a.id).localeCompare(b.label ?? b.id))
    else list.sort((a, b) => (b.lastRun ?? '').localeCompare(a.lastRun ?? ''))
    return list
  }, [crons, q, status, sort])

  const open = item ? crons.find((c) => c.id === item) : undefined

  if (crons.length === 0) return <EmptyCatalog message={t('noCrons')} />

  return (
    <div>
      <CatalogToolbar
        search={q}
        onSearch={(v) => setParams({ q: v })}
        count={filtered.length}
        groups={[
          {
            id: 'st',
            options: [
              { id: 'active', label: t('statusActive') },
              { id: 'paused', label: t('statusPaused') },
              { id: 'running', label: t('statusRunning') },
            ],
            value: status,
            onChange: (v) => setParams({ st: v }),
          },
        ]}
        sort={{
          options: [
            { id: 'recent', label: t('sortRecent') },
            { id: 'name', label: t('sortName') },
          ],
          value: sort,
          onChange: (v) => setParams({ sort: v }),
        }}
      />
      {filtered.length === 0 ? (
        <EmptyCatalog message={t('noResults')} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((cron, i) => (
            <CronCard key={cron.id} cron={cron} delay={i * 40} onOpen={() => setParams({ item: cron.id })} />
          ))}
        </div>
      )}
      {open && <CronDetailModal cron={open} onClose={() => setParams({ item: null })} />}
    </div>
  )
}
