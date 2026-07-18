'use client'
import { useState, useMemo, useCallback } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { useOpsLogs, type OpsEvent, type OpsEventType } from '../hooks/useOpsLogs'
import { RefreshCw, WifiOff, Wifi, Filter } from 'lucide-react'
import type { Locale } from '@/i18n/config'
import { LOCALE_TAG } from '@/i18n/config'

// ─── Event display config ──────────────────────────────────────────────────
// `label` holds a suffix into ops.logs.events.* (not literal text).

const EVENT_CONFIG: Record<OpsEventType, { label: string; color: string; icon: string }> = {
  session_start:   { label: 'sessionStart',  color: 'text-blue-400',   icon: '▶' },
  session_compact: { label: 'sessionCompact',  color: 'text-yellow-400', icon: '◆' },
  tool_start:      { label: 'toolStart',     color: 'text-primary', icon: '⚡' },
  tool_done:       { label: 'toolDone',     color: 'text-green-400',  icon: '✓' },
  tool_error:      { label: 'toolError', color: 'text-red-400',    icon: '✗' },
  agent_text:      { label: 'agentText',     color: 'text-muted',   icon: '·' },
  agent_result:    { label: 'agentResult',   color: 'text-emerald-400', icon: '●' },
  agent_error:     { label: 'agentError',    color: 'text-red-400',    icon: '✗' },
  cron_start:      { label: 'cronStart',     color: 'text-cyan-400',   icon: '⏱' },
  cron_done:       { label: 'cronDone',     color: 'text-green-400',  icon: '✓' },
  cron_error:      { label: 'cronError', color: 'text-red-400',    icon: '✗' },
  stderr:          { label: 'stderr',   color: 'text-orange-400', icon: '⚠' },
  rate_limit:      { label: 'rateLimit',     color: 'text-red-400',    icon: '⛔' },
}

// `label` holds a suffix into ops.logs.sources.* (not literal text).
const SOURCE_BADGES: Record<string, { label: string; className: string }> = {
  web:      { label: 'web',  className: 'bg-blue-500/20 text-blue-400' },
  cron:     { label: 'cron', className: 'bg-cyan-500/20 text-cyan-400' },
  system:   { label: 'system',  className: 'bg-card text-muted' },
}

type FilterSource = 'all' | 'web' | 'cron'

// ─── Helpers ────────────────────────────────────────────────────────────────

function formatTime(ts: number, locale: Locale): string {
  const d = new Date(ts)
  return d.toLocaleTimeString(LOCALE_TAG[locale], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

type LogsT = (key: string, vars?: Record<string, string | number | Date>) => string

function formatAgo(t: LogsT, ts: number): string {
  const diff = Date.now() - ts
  if (diff < 1_000) return t('now')
  if (diff < 60_000) return `${Math.floor(diff / 1_000)}s`
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h`
  return `${Math.floor(diff / 86_400_000)}d`
}

function formatEventDetail(t: LogsT, event: OpsEvent): string {
  const d = event.data
  switch (event.type) {
    case 'session_start':
      return `${d['model'] ?? t('unknown')} — ${String(d['prompt'] ?? '').slice(0, 80)}${String(d['prompt'] ?? '').length > 80 ? '...' : ''}`
    case 'session_compact':
      return `${d['tokensBefore'] ?? '?'} → ${d['tokensAfter'] ?? '?'} ${t('unitTokens')}`
    case 'tool_start':
      return String(d['toolName'] ?? '')
    case 'tool_done':
      return `${d['toolName']} — ${d['durationMs']}ms`
    case 'agent_result':
      return `$${Number(d['costUsd'] ?? 0).toFixed(4)} — ${d['inputTokens']}in/${d['outputTokens']}out — ${d['durationMs']}ms — ${d['numTurns']} ${t('unitTurns')}`
    case 'agent_error':
      return String(d['error'] ?? '').slice(0, 120)
    case 'cron_start':
      return String(d['jobId'] ?? '')
    case 'cron_done':
      return `${d['jobId']} — ${d['resultLength']} ${t('unitChars')}`
    case 'cron_error':
      return `${d['jobId']} — ${String(d['error'] ?? '').slice(0, 80)}`
    default:
      return JSON.stringify(d).slice(0, 100)
  }
}

// ─── Detail panel ────────────────────────────────────────────────────────────

function DetailField({ label, value }: { label: string; value: string | number | undefined | null }) {
  if (value === undefined || value === null || value === '') return null
  return (
    <div className="flex gap-2">
      <span className="text-muted/70 shrink-0 w-[80px] text-right">{label}</span>
      <span className="text-foreground/70 break-all whitespace-pre-wrap">{String(value)}</span>
    </div>
  )
}

function EventDetail({ event }: { event: OpsEvent }) {
  const t = useTranslations('ops.logs')
  const d = event.data
  return (
    <div className="px-3 py-2 ml-[60px] border-l border-border-subtle flex flex-col gap-1 text-xs font-mono bg-card/40">
      <DetailField label={t('fields.eventId')} value={event.id} />
      <DetailField label={t('fields.session')} value={event.sessionId} />
      <DetailField label={t('fields.time')} value={new Date(event.timestamp).toISOString()} />
      {event.type === 'session_start' && (
        <>
          <DetailField label={t('fields.model')} value={d['model'] as string} />
          <div className="flex gap-2">
            <span className="text-muted/70 shrink-0 w-[80px] text-right">{t('fields.prompt')}</span>
            <span className="text-foreground/70 break-all whitespace-pre-wrap max-h-[200px] overflow-y-auto">
              {String(d['prompt'] ?? '')}
            </span>
          </div>
        </>
      )}
      {event.type === 'session_compact' && (
        <>
          <DetailField label={t('fields.before')} value={t('tokensValue', { n: String(d['tokensBefore']) })} />
          <DetailField label={t('fields.after')} value={t('tokensValue', { n: String(d['tokensAfter']) })} />
        </>
      )}
      {(event.type === 'tool_start' || event.type === 'tool_done') && (
        <>
          <DetailField label={t('fields.tool')} value={d['toolName'] as string} />
          {d['durationMs'] !== undefined && <DetailField label={t('fields.duration')} value={`${d['durationMs']}ms`} />}
          {d['input'] !== undefined && (
            <div className="flex gap-2">
              <span className="text-muted/70 shrink-0 w-[80px] text-right">{t('fields.input')}</span>
              <pre className="text-muted break-all whitespace-pre-wrap max-h-[150px] overflow-y-auto">
                {typeof d['input'] === 'string' ? d['input'] : JSON.stringify(d['input'], null, 2)}
              </pre>
            </div>
          )}
        </>
      )}
      {event.type === 'agent_result' && (
        <>
          <DetailField label={t('fields.model')} value={d['model'] as string} />
          <DetailField label={t('fields.cost')} value={`$${Number(d['costUsd'] ?? 0).toFixed(4)}`} />
          <DetailField label={t('fields.tokens')} value={`${d['inputTokens']} in / ${d['outputTokens']} out`} />
          <DetailField label={t('fields.duration')} value={`${d['durationMs']}ms`} />
          <DetailField label={t('fields.turns')} value={d['numTurns'] as number} />
          <DetailField label={t('fields.result')} value={`${d['resultLength']} chars`} />
        </>
      )}
      {(event.type === 'agent_error' || event.type === 'tool_error' || event.type === 'cron_error') && (
        <div className="flex gap-2">
          <span className="text-muted/70 shrink-0 w-[80px] text-right">{t('fields.error')}</span>
          <span className="text-red-400/80 break-all whitespace-pre-wrap">{String(d['error'] ?? d['message'] ?? JSON.stringify(d))}</span>
        </div>
      )}
      {(event.type === 'cron_start' || event.type === 'cron_done') && (
        <>
          <DetailField label={t('fields.job')} value={d['jobId'] as string} />
          {d['resultLength'] !== undefined && <DetailField label={t('fields.output')} value={`${d['resultLength']} chars`} />}
        </>
      )}
    </div>
  )
}

// ─── Event row ──────────────────────────────────────────────────────────────

function EventRow({ event, expanded, onToggle }: { event: OpsEvent; expanded: boolean; onToggle: () => void }) {
  const t = useTranslations('ops.logs')
  const locale = useLocale() as Locale
  const config = EVENT_CONFIG[event.type] ?? { label: event.type, color: 'text-muted/80', icon: '?' }
  const label = EVENT_CONFIG[event.type] ? t(`events.${config.label}`) : config.label
  const source = SOURCE_BADGES[event.source] ?? SOURCE_BADGES['system']
  const sourceLabel = SOURCE_BADGES[event.source] ? t(`sources.${source.label}`) : t('sources.system')

  return (
    <div>
      <div
        onClick={onToggle}
        className={`flex items-start gap-2 py-1.5 px-3 hover:bg-card/60 transition-colors group text-xs font-mono cursor-pointer select-none ${expanded ? 'bg-card/40' : ''}`}
      >
        {/* Timestamp */}
        <span className="text-muted/60 shrink-0 w-[60px]" title={new Date(event.timestamp).toISOString()}>
          {formatTime(event.timestamp, locale)}
        </span>

        {/* Source badge */}
        <span className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold leading-none ${source.className}`}>
          {sourceLabel}
        </span>

        {/* Event icon + label */}
        <span className={`shrink-0 w-[14px] text-center ${config.color}`}>{config.icon}</span>
        <span className={`shrink-0 w-[60px] ${config.color} font-medium`}>{label}</span>

        {/* Detail */}
        <span className="text-muted truncate min-w-0">
          {formatEventDetail(t, event)}
        </span>

        {/* Expand indicator + relative time */}
        <span className={`shrink-0 ml-auto text-muted/40 transition-opacity ${expanded ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
          {expanded ? '▾' : '▸'} {formatAgo(t, event.timestamp)}
        </span>
      </div>
      {expanded && <EventDetail event={event} />}
    </div>
  )
}

// ─── Main component ─────────────────────────────────────────────────────────

export function AgentLogs() {
  const t = useTranslations('ops.logs')
  const { events, connected, error, reconnect } = useOpsLogs()
  const [filter, setFilter] = useState<FilterSource>('all')
  const [showTools, setShowTools] = useState(true)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const toggleExpand = useCallback((id: string) => {
    setExpandedId((prev) => (prev === id ? null : id))
  }, [])

  const filtered = useMemo(() => {
    let result = events
    if (filter !== 'all') {
      result = result.filter((e) => e.source === filter)
    }
    if (!showTools) {
      result = result.filter((e) => e.type !== 'tool_start' && e.type !== 'tool_done')
    }
    return result
  }, [events, filter, showTools])

  // Stats
  const toolCount = useMemo(() => events.filter((e) => e.type === 'tool_start').length, [events])
  const errorCount = useMemo(() => events.filter((e) => e.type.includes('error')).length, [events])

  if (error && events.length === 0) {
    return (
      <div className="text-center py-12">
        <WifiOff size={24} className="mx-auto text-muted/60 mb-3" />
        <p className="text-sm text-muted">{t('loadFailed')}</p>
        <p className="text-xs text-muted/70 mt-1">{t('loadFailedBody')}</p>
        <button
          onClick={reconnect}
          className="mt-3 text-xs text-muted hover:text-foreground/75 flex items-center gap-1.5 mx-auto transition-colors"
        >
          <RefreshCw size={12} />
          {t('retry')}
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header bar */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-border-subtle">
        <div className="flex items-center gap-3">
          {/* Connection indicator */}
          <div className="flex items-center gap-1.5">
            {connected ? (
              <Wifi size={12} className="text-green-400" />
            ) : (
              <WifiOff size={12} className="text-muted/60" />
            )}
            <span className={`text-[10px] font-medium ${connected ? 'text-green-400' : 'text-muted/60'}`}>
              {connected ? t('live') : t('offline')}
            </span>
          </div>

          {/* Stats */}
          <span className="text-[10px] text-muted/70">
            {t('stats', { events: events.length, tools: toolCount, errors: errorCount })}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Source filter */}
          <div className="flex items-center gap-0.5">
            <Filter size={10} className="text-muted/60 mr-1" />
            {(['all', 'web', 'cron'] as FilterSource[]).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors
                  ${filter === f ? 'bg-card-active text-foreground/70' : 'text-muted/60 hover:text-muted'}
                `}
              >
                {f === 'all' ? t('filterAll') : f.toUpperCase()}
              </button>
            ))}
          </div>

          {/* Toggle tool calls */}
          <button
            onClick={() => setShowTools(!showTools)}
            className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors
              ${showTools ? 'bg-primary/20 text-primary' : 'text-muted/60 hover:text-muted'}
            `}
          >
            {t('toolsToggle')}
          </button>

        </div>
      </div>

      {/* Log stream */}
      <div className="flex-1 overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-sm text-muted/80">{t('waitingForActivity')}</p>
            <p className="text-xs text-muted/40 mt-1">{t('waitingForActivityBody')}</p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.03]">
            {filtered.map((event) => (
              <EventRow key={event.id} event={event} expanded={expandedId === event.id} onToggle={() => toggleExpand(event.id)} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
