'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Bot, MessageSquare, Send, Wrench, ArrowRightLeft } from 'lucide-react'
import { DemoBadge } from '@/shared/components/DemoBadge'
import { DemoModeHint } from '@/shared/components/DemoModeHint'
import { demoConversationMessages, demoConversations } from './data'
import type { Locale } from '@/i18n/config'

/**
 * The demo chat view (demo-mode epic, PRP 08) — a fully separate,
 * read-mostly tree, not a `demo` prop threaded through `useChat.ts`/
 * `ChatPanel.tsx` (1200+ and 2200+ lines of real SSE streaming, tool-call
 * rendering, and voice wiring). Never imports either — see
 * `data.ts`'s header comment.
 *
 * Sending is disabled with an explanation rather than faked (epic PRP 08's
 * own recommendation): a fabricated assistant reply is the one piece of
 * demo data in this whole epic that could be mistaken for the product
 * actually working, and there is no honest way to "stream" a canned
 * response that doesn't eventually look scripted.
 *
 * The voice tab is untouched and real — a separate tree needing live
 * credentials to do anything, with no honest way to demo it either.
 */
export function DemoChat({ headerAction }: { headerAction?: ReactNode }) {
  const t = useTranslations('chat')
  const td = useTranslations('chat.demo')
  const locale = useLocale() as Locale

  const conversations = useMemo(() => demoConversations(locale), [locale])
  const [selectedId, setSelectedId] = useState<string | null>(conversations[0]?.id ?? null)
  const messages = useMemo(
    () => (selectedId ? demoConversationMessages(selectedId, locale) : null),
    [selectedId, locale],
  )

  return (
    <div className="flex h-full min-h-0">
      <div className="flex h-full w-64 shrink-0 flex-col border-r border-border-subtle">
        <div className="flex items-center justify-between gap-2 border-b border-border-subtle px-3 py-3">
          <span className="text-[10px] font-semibold uppercase tracking-widest text-muted/80">{t('sessions.title')}</span>
          <DemoBadge />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto py-1.5">
          {conversations.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedId(c.id)}
              className={`flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left transition-colors ${selectedId === c.id ? 'bg-primary/10' : 'hover:bg-card-hover'}`}
            >
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
                <Bot className="size-3 shrink-0 text-muted" /> {c.agentName}
              </span>
              <span className="line-clamp-1 text-[11px] text-muted">{c.firstPrompt}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-2 border-b border-border-subtle px-4 py-2.5">
          <span className="text-xs font-semibold text-foreground">{conversations.find((c) => c.id === selectedId)?.agentName}</span>
          {headerAction}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          {!messages || messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
              <MessageSquare className="size-5 text-muted/40" />
              <p className="text-[11px] text-muted/70">{t('sessions.empty')}</p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {messages.map((m, i) => {
                if (m.role === 'tool' || m.role === 'delegate') {
                  return (
                    <div key={i} className="flex items-center gap-2 self-start rounded-lg border border-border-subtle bg-card/60 px-3 py-1.5 text-[11px] text-muted">
                      {m.role === 'delegate' ? <ArrowRightLeft className="size-3 shrink-0" /> : <Wrench className="size-3 shrink-0" />}
                      <span>{m.text}</span>
                      {m.detail && <code className="rounded bg-card px-1.5 py-0.5 text-[10px]">{m.detail}</code>}
                    </div>
                  )
                }
                const isUser = m.role === 'user'
                return (
                  <div
                    key={i}
                    className={`max-w-[75%] rounded-xl px-3 py-2 text-sm ${isUser ? 'self-end bg-primary text-white' : 'self-start bg-card'}`}
                  >
                    {m.text}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <DemoModeHint className="px-4 text-[11px] text-muted" />

        <div className="border-t border-border-subtle p-3">
          <div className="flex items-center gap-2 rounded-xl border border-border-subtle bg-card/60 px-3 py-2 opacity-60">
            <input
              disabled
              placeholder={t('composer.placeholder')}
              title={td('sendDisabled')}
              className="flex-1 bg-transparent text-sm outline-none"
            />
            <Send className="size-4 shrink-0 text-muted" />
          </div>
          <p className="mt-1.5 text-[11px] text-muted">{td('sendDisabled')}</p>
        </div>
      </div>
    </div>
  )
}
