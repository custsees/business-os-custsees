'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { Bot, User, Wrench, ExternalLink, Loader2 } from 'lucide-react'
import { Modal } from '@/shared/components/Modal'
import { relativeTime } from '../../lib/format'
import type { DeckSessionInfo, DeckTranscriptEntry } from '../../types'

interface TranscriptSheetProps {
  session: DeckSessionInfo
  onClose: () => void
}

// Visor de transcript read-only (Modal-based) — usuario/asistente + marcadores
// de tool usada, sin payloads (contrato del daemon: solo nombres de tools).
export function TranscriptSheet({ session, onClose }: TranscriptSheetProps) {
  const t = useTranslations('deck.sessions')
  const locale = useLocale()
  const [entries, setEntries] = useState<DeckTranscriptEntry[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    setEntries(null)
    setFailed(false)
    fetch(`/api/deck/sessions/${encodeURIComponent(session.sdkSessionId)}/transcript`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data: { entries: DeckTranscriptEntry[] }) => {
        if (!cancelled) setEntries(data.entries)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [session.sdkSessionId])

  return (
    <Modal
      open
      onClose={onClose}
      title={session.summary || t('untitled')}
      footer={
        session.resumable ? (
          <Link
            href={`/chat?sessionId=${encodeURIComponent(session.chatKey ?? '')}`}
            className="deck-chip-btn deck-chip-btn-active inline-flex"
          >
            <ExternalLink className="size-3.5" aria-hidden="true" />
            {t('resumeInChat')}
          </Link>
        ) : (
          <span className="text-[11px] text-muted">{t('viewOnly')}</span>
        )
      }
    >
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
        {session.agentId && <span className="deck-chip">{session.agentId}</span>}
        <span>{t('turnCount', { count: session.turns })}</span>
        <span>·</span>
        <span>{t('toolCallCount', { count: session.toolCalls })}</span>
        {session.lastAt && <span className="ml-auto">{relativeTime(session.lastAt, locale)}</span>}
      </div>
      {failed && <p className="py-6 text-center text-xs text-muted">{t('transcriptUnavailable')}</p>}
      {!failed && entries === null && (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="size-4 animate-spin text-muted" aria-hidden="true" />
        </div>
      )}
      {entries !== null && entries.length === 0 && (
        <p className="py-6 text-center text-xs text-muted">{t('transcriptEmpty')}</p>
      )}
      {entries !== null && entries.length > 0 && (
        <div className="max-h-[50vh] space-y-2 overflow-y-auto">
          {entries.map((entry, i) => (
            <div key={i} className={`flex gap-2 rounded-lg border p-2.5 text-xs ${entry.role === 'user' ? 'border-border-accent bg-card-hover/40' : 'border-border-subtle bg-card-hover/15'}`}>
              {entry.role === 'user' ? (
                <User className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
              ) : (
                <Bot className="mt-0.5 size-3.5 shrink-0 text-muted" aria-hidden="true" />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                {entry.text && <p className="whitespace-pre-wrap text-foreground/85">{entry.text}</p>}
                {entry.tools.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    <Wrench className="size-3 text-muted" aria-hidden="true" />
                    {entry.tools.map((tool, j) => (
                      <span key={j} className="deck-chip">{tool}</span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </Modal>
  )
}
