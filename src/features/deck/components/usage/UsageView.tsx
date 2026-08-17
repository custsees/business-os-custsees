'use client'

import { useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { RotateCw, Gauge, DollarSign, Users, ShieldAlert, Plug } from 'lucide-react'
import { useDeckUsage } from '../../hooks/useDeckUsage'
import { useDeckMcpRuns } from '../../hooks/useDeckMcpRuns'
import { compactNumber, formatUsd, relativeTime } from '../../lib/format'
import type { DeckUsageWindow } from '../../types'

const DAY_OPTIONS = [7, 30, 90] as const

const KNOWN_WINDOW_KEYS = new Set(['five_hour', 'seven_day', 'seven_day_opus', 'seven_day_sonnet', 'seven_day_oauth_apps'])

function utilizationColor(pct: number | null): string {
  if (pct === null) return 'bg-muted/30'
  if (pct >= 90) return 'bg-red-500'
  if (pct >= 70) return 'bg-amber-500'
  return 'bg-emerald-500'
}

function UtilizationBar({ w, locale, t }: { w: DeckUsageWindow; locale: string; t: ReturnType<typeof useTranslations<'deck.usage'>> }) {
  const label = KNOWN_WINDOW_KEYS.has(w.window) ? t(`windows.${w.window}`) : w.window
  const pct = w.utilization
  const resetsAgo = w.resetsAt ? relativeTime(w.resetsAt, locale) : null
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-medium text-foreground/85">{label}</span>
        <span className="text-muted">
          {pct === null ? t('unknownUtilization') : `${Math.round(pct)}%`}
          {resetsAgo && <span className="ml-1.5 text-muted/70">{t('resets', { when: resetsAgo })}</span>}
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-card-hover">
        <div className={`h-full rounded-full transition-all ${utilizationColor(pct)}`} style={{ width: `${Math.min(100, Math.max(0, pct ?? 0))}%` }} />
      </div>
    </div>
  )
}

export function UsageView() {
  const t = useTranslations('deck.usage')
  const locale = useLocale()
  const [days, setDays] = useState<(typeof DAY_OPTIONS)[number]>(7)
  const { data, loading, error, refresh } = useDeckUsage(days)
  const { data: mcpRuns } = useDeckMcpRuns(days)

  if (!data) {
    if (loading) {
      return (
        <div className="flex flex-col gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="deck-card deck-skeleton h-[140px]" />
          ))}
        </div>
      )
    }
    return (
      <div className="flex h-full min-h-[300px] items-center justify-center">
        <div className="deck-card flex max-w-md flex-col items-center gap-3 px-8 py-10 text-center">
          <p className="text-xs text-muted">{error ? t('loadError', { error }) : t('loadEmpty')}</p>
          <button type="button" onClick={refresh} className="deck-chip-btn deck-chip-btn-active">
            <RotateCw className="size-3.5" />
            {t('retry')}
          </button>
        </div>
      </div>
    )
  }

  const { limits, totals, byModel, bySource, byJob, coverage } = data

  return (
    <div className="deck-fade-in flex flex-col gap-3 md:gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted">{t('subtitle')}</p>
        <div className="flex items-center gap-1">
          {DAY_OPTIONS.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`deck-chip-btn ${days === d ? 'deck-chip-btn-active' : ''}`}
            >
              {t('daysOption', { days: d })}
            </button>
          ))}
          <button type="button" onClick={refresh} className="deck-chip-btn" title={t('retry')}>
            <RotateCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 1. Cupo */}
      <div className="deck-card p-4">
        <h3 className="deck-card-title mb-3 flex items-center gap-1.5">
          <Gauge className="size-3.5 text-primary" /> {t('limitsTitle')}
        </h3>
        {!limits && <p className="text-xs text-muted">{t('daemonUnreachable')}</p>}
        {limits && !limits.available && (
          <p className="text-xs text-muted">
            {limits.reason === 'no-subscription' && t('reasonNoSubscription')}
            {limits.reason === 'sdk-unsupported' && t('reasonSdkUnsupported')}
            {limits.reason === 'probe-failed' && t('reasonProbeFailed')}
          </p>
        )}
        {limits?.available && (
          <div className="flex flex-col gap-3">
            {limits.subscriptionType && (
              <span className="deck-chip w-fit">{t('subscriptionType', { type: limits.subscriptionType })}</span>
            )}
            {limits.rateLimits.length === 0 ? (
              <p className="text-xs text-muted">{t('noWindows')}</p>
            ) : (
              limits.rateLimits.map((w) => <UtilizationBar key={w.window} w={w} locale={locale} t={t} />)
            )}
            {limits.lastEvent && limits.lastEvent.status !== 'allowed' && (
              <p className="flex items-center gap-1.5 text-[11px] text-amber-400/90">
                <ShieldAlert className="size-3.5 shrink-0" />
                {t('lastEventWarning', { status: limits.lastEvent.status, ago: relativeTime(limits.lastEvent.receivedAt, locale) ?? '' })}
              </p>
            )}
          </div>
        )}
      </div>

      {/* 2. Costo-equivalente */}
      <div className="deck-card p-4">
        <h3 className="deck-card-title mb-2 flex items-center gap-1.5">
          <DollarSign className="size-3.5 text-primary" /> {t('costTitle')}
        </h3>
        <div className="deck-stat-value mb-1">{formatUsd(totals.costUsdEquivalent, locale)}</div>
        <p className="mb-2 text-[11px] text-muted">{t('costNote')}</p>
        <p className="mb-2 text-[11px] text-muted">{t('connectedActionsNote')}</p>
        <div className="flex flex-wrap gap-3 text-[11px] text-muted">
          <span>{t('totalInputTokens', { n: compactNumber(totals.totalInputTokens, locale) })}</span>
          <span>{t('outputTokens', { n: compactNumber(totals.outputTokens, locale) })}</span>
          <span>{t('runsCounted', { n: totals.runs })}</span>
        </div>
      </div>

      {/* 3. Quién consume */}
      <div className="deck-card p-4">
        <h3 className="deck-card-title mb-2 flex items-center gap-1.5">
          <Users className="size-3.5 text-primary" /> {t('breakdownTitle')}
        </h3>
        {byJob.length === 0 && byModel.length === 0 ? (
          <p className="text-xs text-muted">{t('noBreakdown')}</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {byJob.length > 0 && (
              <div>
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted/70">{t('byJob')}</p>
                <ul className="flex flex-col gap-1 text-xs">
                  {byJob.slice(0, 8).map((j) => (
                    <li key={j.jobId} className="flex items-center justify-between gap-2">
                      <span className="truncate text-foreground/85">{j.jobId}</span>
                      <span className="shrink-0 text-muted">{formatUsd(j.costUsdEquivalent, locale)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {byModel.length > 0 && (
              <div>
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted/70">{t('byModel')}</p>
                <ul className="flex flex-col gap-1 text-xs">
                  {byModel.slice(0, 8).map((m) => (
                    <li key={m.model} className="flex items-center justify-between gap-2">
                      <span className="truncate text-foreground/85">{m.model}</span>
                      <span className="shrink-0 text-muted">{formatUsd(m.costUsdEquivalent, locale)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {bySource.length > 0 && (
              <div>
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted/70">{t('bySource')}</p>
                <ul className="flex flex-col gap-1 text-xs">
                  {bySource.map((s) => (
                    <li key={s.source} className="flex items-center justify-between gap-2">
                      <span className="truncate text-foreground/85">{s.source}</span>
                      <span className="shrink-0 text-muted">{formatUsd(s.costUsdEquivalent, locale)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 4. Cobertura */}
      <div className="deck-card p-4">
        <h3 className="deck-card-title mb-2">{t('coverageTitle')}</h3>
        <p className="text-xs text-muted">
          {t('coverageBody', { withUsage: coverage.runsWithUsage, withoutUsage: coverage.runsWithoutUsage })}
        </p>
        {coverage.erroredRuns > 0 && (
          <p className="mt-1 text-xs text-muted">
            {t('coverageErrored', { n: coverage.erroredRuns })}{' '}
            <a href="/deck?view=logs" className="text-primary hover:underline">{t('coverageErroredLink')}</a>
          </p>
        )}
        {coverage.truncated && <p className="mt-1 text-[11px] text-amber-400/90">{t('coverageTruncated')}</p>}
      </div>

      {/* 5. Conexiones MCP remotas (dapta-mcp-integration PRP 05) — shown as
          soon as any connection is active, not gated behind its first call:
          a fresh Dapta connection with zero traffic still deserves visible
          confirmation that Deck sees it, not silence until the first tool
          call happens to land. */}
      {mcpRuns && (mcpRuns.totalCalls > 0 || mcpRuns.connections.length > 0) && (
        <div className="deck-card p-4">
          <h3 className="deck-card-title mb-2 flex items-center gap-1.5">
            <Plug className="size-3.5 text-primary" /> {t('mcpRunsTitle')}
          </h3>
          <p className="mb-2 text-[11px] text-muted">{t('mcpRunsSubtitle', { count: mcpRuns.totalCalls })}</p>
          {mcpRuns.totalCalls === 0 ? (
            <ul className="flex flex-col gap-1 text-xs">
              {mcpRuns.connections.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2">
                  <span className="truncate text-foreground/85">{c.displayName}</span>
                  <span className="shrink-0 text-muted">{t('mcpRunsNoCallsYet')}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted/70">{t('mcpRunsByConnection')}</p>
                <ul className="flex flex-col gap-1 text-xs">
                  {mcpRuns.byConnection.slice(0, 8).map((c) => (
                    <li key={`${c.provider}:${c.serverName}`} className="flex items-center justify-between gap-2">
                      <span className="truncate text-foreground/85">{c.serverName}</span>
                      <span className="shrink-0 text-muted">{compactNumber(c.count, locale)}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted/70">{t('mcpRunsByTool')}</p>
                <ul className="flex flex-col gap-1 text-xs">
                  {mcpRuns.byTool.slice(0, 8).map((tl) => (
                    <li key={`${tl.serverName}:${tl.toolName}`} className="flex items-center justify-between gap-2">
                      <span className="truncate text-foreground/85">{tl.toolName}</span>
                      <span className="shrink-0 text-muted">{compactNumber(tl.count, locale)}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted/70">{t('mcpRunsByStatus')}</p>
                <ul className="flex flex-col gap-1 text-xs">
                  {mcpRuns.byStatus.map((s) => (
                    <li key={s.status} className="flex items-center justify-between gap-2">
                      <span className="truncate text-foreground/85">{t.has(`mcpRunStatus.${s.status}`) ? t(`mcpRunStatus.${s.status}` as 'mcpRunStatus.ok') : s.status}</span>
                      <span className="shrink-0 text-muted">{compactNumber(s.count, locale)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          {mcpRuns.truncated && <p className="mt-2 text-[11px] text-amber-400/90">{t('coverageTruncated')}</p>}
        </div>
      )}
    </div>
  )
}
