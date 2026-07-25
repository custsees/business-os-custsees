'use client'

import { useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Loader2, Search, Sparkles, Square, Telescope } from 'lucide-react'

/**
 * Recall — Ask mode. Streams /api/deck/ask (SSE passthrough of the daemon's
 * ephemeral /synthesize turn — see that route's comment). `tool_start` events
 * for search_history surface as a "buscando…" indicator; the daemon doesn't
 * emit tool_result over SSE (translate.ts), so results aren't independently
 * re-rendered as citations — the model's own prose IS the answer, same as
 * every other agent turn in this app.
 */
export function AskPanel() {
  const t = useTranslations('deck.recall')
  const [question, setQuestion] = useState('')
  const [running, setRunning] = useState(false)
  const [searching, setSearching] = useState(false)
  const [answer, setAnswer] = useState('')
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const runIdRef = useRef(0)

  const run = async () => {
    if (running || !question.trim()) return
    setError(null)
    setAnswer('')
    setSearching(false)
    setRunning(true)
    const myRun = ++runIdRef.current
    const isStale = () => myRun !== runIdRef.current
    const ac = new AbortController()
    abortRef.current = ac
    let acc = ''
    try {
      const res = await fetch('/api/deck/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
        signal: ac.signal,
      })
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => null)
        throw new Error(j?.message ?? `HTTP ${res.status}`)
      }
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const parts = buffer.split('\n\n')
        buffer = parts.pop() ?? ''
        for (const part of parts) {
          const line = part.trim()
          if (!line.startsWith('data:')) continue
          const payload = line.slice(5).trim()
          if (payload === '[DONE]') continue
          let evt: { type: string; text?: string; message?: string; toolName?: string }
          try {
            evt = JSON.parse(payload)
          } catch {
            continue
          }
          if (isStale()) return
          if (evt.type === 'tool_start' && evt.toolName?.includes('search_history')) {
            setSearching(true)
          } else if (evt.type === 'text_delta' && evt.text) {
            acc += evt.text
            setAnswer(acc)
            setSearching(false)
          } else if (evt.type === 'result' && evt.text) {
            acc = evt.text
            setAnswer(acc)
            setSearching(false)
          } else if (evt.type === 'error') {
            throw new Error(evt.message ?? t('askError'))
          }
        }
      }
      if (isStale()) return
      if (!acc.trim() && !ac.signal.aborted) setError(t('askEmpty'))
    } catch (e) {
      if (!isStale() && !ac.signal.aborted) setError(String(e instanceof Error ? e.message : e))
    } finally {
      if (!isStale()) {
        setRunning(false)
        setSearching(false)
      }
    }
  }

  const stop = () => {
    abortRef.current?.abort()
    setRunning(false)
    setSearching(false)
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void run()
            }
          }}
          placeholder={t('askPlaceholder')}
          rows={2}
          className="min-w-0 flex-1 resize-none rounded-xl border border-border-subtle bg-card/60 px-3 py-2 text-xs text-foreground placeholder:text-muted focus:border-border-accent focus:outline-none"
        />
        <button
          type="button"
          onClick={running ? stop : run}
          disabled={!running && !question.trim()}
          className="deck-chip-btn deck-chip-btn-active shrink-0 justify-center px-4 disabled:opacity-40"
        >
          {running ? (
            <>
              <Square className="size-3.5" aria-hidden="true" />
              {t('stop')}
            </>
          ) : (
            <>
              <Sparkles className="size-3.5" aria-hidden="true" />
              {t('ask')}
            </>
          )}
        </button>
      </div>

      {searching && (
        <div className="flex items-center gap-2 text-[11px] text-muted">
          <Search className="size-3.5 animate-pulse text-primary" aria-hidden="true" />
          {t('searchingHistory')}
        </div>
      )}
      {running && !searching && !answer && (
        <div className="flex items-center gap-2 text-[11px] text-muted">
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          {t('thinking')}
        </div>
      )}
      {error && <p className="text-xs text-error">{error}</p>}

      {answer ? (
        <div className="deck-card p-4">
          <div className="cerebro-md text-xs leading-relaxed text-foreground/90">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{answer}</ReactMarkdown>
          </div>
        </div>
      ) : (
        !running && !error && (
          <div className="deck-fade-in flex min-h-[160px] items-center justify-center">
            <div className="deck-card flex max-w-md flex-col items-center gap-2 px-8 py-8 text-center">
              <Telescope className="size-6 text-muted" aria-hidden="true" />
              <p className="text-xs text-muted">{t('askHint')}</p>
            </div>
          </div>
        )
      )}
    </div>
  )
}
