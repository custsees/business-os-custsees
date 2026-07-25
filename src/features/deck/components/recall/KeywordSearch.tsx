'use client'

import { useEffect, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Search, Loader2, Bot } from 'lucide-react'
import { relativeTime } from '../../lib/format'
import { EmptyCatalog } from '../library/EmptyCatalog'
import { Highlighted } from './Highlighted'
import type { RecallHit } from '../../types'

const DEBOUNCE_MS = 350

export function KeywordSearch() {
  const t = useTranslations('deck.recall')
  const locale = useLocale()
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<RecallHit[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const seqRef = useRef(0)

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    const q = query.trim()
    if (!q) {
      setHits(null)
      setLoading(false)
      setFailed(false)
      return
    }
    setLoading(true)
    setFailed(false)
    const mySeq = ++seqRef.current
    debounceRef.current = setTimeout(() => {
      fetch(`/api/deck/recall?q=${encodeURIComponent(q)}`, { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
        .then((data: { hits: RecallHit[] }) => {
          if (mySeq === seqRef.current) {
            setHits(data.hits)
            setLoading(false)
          }
        })
        .catch(() => {
          if (mySeq === seqRef.current) {
            setFailed(true)
            setLoading(false)
          }
        })
    }, DEBOUNCE_MS)
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [query])

  return (
    <div className="flex flex-col gap-3">
      <label className="deck-search max-w-full sm:max-w-md">
        <Search className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('keywordPlaceholder')}
          className="w-full bg-transparent text-xs outline-none placeholder:text-muted"
          autoFocus
        />
        {loading && <Loader2 className="size-3.5 shrink-0 animate-spin text-muted" aria-hidden="true" />}
      </label>

      {!query.trim() && <EmptyCatalog message={t('keywordHint')} />}
      {failed && <EmptyCatalog message={t('searchFailed')} />}
      {hits !== null && !failed && hits.length === 0 && <EmptyCatalog message={t('noHits')} />}
      {hits !== null && hits.length > 0 && (
        <ul className="flex flex-col gap-2">
          {hits.map((hit) => {
            const ago = relativeTime(hit.createdAt, locale)
            return (
              <li key={hit.id} className="deck-card deck-fade-in p-3.5">
                <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                  <span className="deck-chip">{hit.source}</span>
                  {hit.status === 'error' && <span className="deck-chip deck-chip-warn">{hit.status}</span>}
                  {hit.agentId && (
                    <span className="deck-chip">
                      <Bot className="size-3" aria-hidden="true" />
                      {hit.agentId}
                    </span>
                  )}
                  {ago && <span className="ml-auto">{ago}</span>}
                </div>
                {hit.promptSnippet && (
                  <p className="text-xs text-foreground/85">
                    <span className="mr-1 text-[10px] font-semibold uppercase tracking-wide text-muted">{t('prompt')}</span>
                    <Highlighted text={hit.promptSnippet} />
                  </p>
                )}
                {hit.responseSnippet && (
                  <p className="mt-1 text-xs text-foreground/70">
                    <span className="mr-1 text-[10px] font-semibold uppercase tracking-wide text-muted">{t('response')}</span>
                    <Highlighted text={hit.responseSnippet} />
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
