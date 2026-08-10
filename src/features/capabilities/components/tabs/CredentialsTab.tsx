'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Check, X, HelpCircle, WifiOff, CalendarDays } from 'lucide-react'
import { useGoogleCalendarConnections } from '@/features/calendar/hooks/useGoogleCalendarConnections'

/**
 * Credentials tab (PRP 25) — status only, NEVER a value. `GET
 * /api/capabilities/credentials` already enforces that server-side; this
 * component doesn't even have a code path that could render one.
 *
 * The one thing this file has to get right: a daemon that's merely offline
 * must read differently from "nobody configured Telegram". Conflating the
 * two is the same mistake this codebase already made once with
 * `latest_close: null` rendering as "patrimonio cero" — a real fact
 * (daemon unreachable) collapsing into a look-alike but wrong one
 * (credential missing).
 */

interface CredentialStatus {
  key: string
  group: string
  required: boolean
  set: boolean | null
}

interface CredentialsResponse {
  credentials: CredentialStatus[]
  daemonReachable: boolean
}

const GROUP_ORDER = ['core', 'agent', 'connections', 'notifications', 'calendar', 'telegram', 'voice', 'brain'] as const

function StatusBadge({ set, required, unreachable }: { set: boolean | null; required: boolean; unreachable: boolean }) {
  const t = useTranslations('capabilities.credentials')
  if (unreachable) {
    return (
      <span className="deck-chip deck-chip-warn">
        <HelpCircle size={11} /> {t('daemonUnreachable')}
      </span>
    )
  }
  if (set) {
    return (
      <span className="deck-chip" style={{ color: 'var(--success)' }}>
        <Check size={11} /> {t('set')}
      </span>
    )
  }
  return (
    <span className="deck-chip">
      <X size={11} /> {t('missing')}{!required ? ` (${t('optional')})` : ''}
    </span>
  )
}

export function CredentialsTab() {
  const t = useTranslations('capabilities.credentials')
  const tInt = useTranslations('capabilities.integrations')
  const router = useRouter()
  const [data, setData] = useState<CredentialsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const { loading: gcalLoading, personal, business } = useGoogleCalendarConnections()

  useEffect(() => {
    let cancelled = false
    fetch('/api/capabilities/credentials', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => { if (!cancelled) setData(json) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  if (loading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {[0, 1, 2, 3].map((i) => <div key={i} className="deck-card deck-skeleton h-[120px]" />)}
      </div>
    )
  }

  const credentials = data?.credentials ?? []
  const daemonReachable = data?.daemonReachable ?? false
  const byGroup = new Map<string, CredentialStatus[]>()
  for (const c of credentials) {
    const list = byGroup.get(c.group) ?? []
    list.push(c)
    byGroup.set(c.group, list)
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted">{t('subtitle')}</p>

      {!daemonReachable && (
        <div className="flex items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 px-4 py-2.5 text-xs text-warning">
          <WifiOff size={14} /> {t('daemonUnreachableBody')}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {GROUP_ORDER.map((group) => {
          const entries = byGroup.get(group)
          if (!entries || entries.length === 0) return null
          return (
            <div key={group} className="titanium-panel rounded-2xl p-4 space-y-2.5">
              <h3 className="text-xs uppercase tracking-widest text-muted font-semibold">{t(`groups.${group}`)}</h3>
              <div className="space-y-1.5">
                {entries.map((c) => {
                  // Telegram entries and the daemon-sourced ANTHROPIC_API_KEY in
                  // "agent" are the only ones whose `set: null` really means
                  // "couldn't ask" — everything else is checked locally by the
                  // app itself, so it's always a real true/false.
                  const isDaemonSourced = c.group === 'telegram' || c.key === 'ANTHROPIC_API_KEY'
                  const unreachable = isDaemonSourced && !daemonReachable
                  return (
                    <div key={c.key} className="flex items-center justify-between gap-2 text-sm">
                      <code className="text-[11px] text-foreground/80 truncate">{c.key}</code>
                      <StatusBadge set={c.set} required={c.required} unreachable={unreachable} />
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}

        {/* Todoist syncs via a standalone script outside the app and the
            daemon (integrations/todoist/sync.py) — neither process can see
            its token, so this is the one row that's honestly unverifiable
            rather than pretending a checkmark. */}
        <div className="titanium-panel rounded-2xl p-4 space-y-2.5">
          <h3 className="text-xs uppercase tracking-widest text-muted font-semibold">{t('groups.todoist')}</h3>
          <div className="flex items-center justify-between gap-2 text-sm">
            <code className="text-[11px] text-foreground/80">TODOIST_API_TOKEN</code>
            <span className="deck-chip">
              <HelpCircle size={11} /> {t('todoistExternal')}
            </span>
          </div>
          <p className="text-[11px] text-muted">{t('todoistExternalBody')}</p>
        </div>
      </div>

      <section className="titanium-panel rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-xs uppercase tracking-widest text-muted font-semibold">{t('oauthConnections')}</h3>
          <button
            onClick={() => router.push('/capabilities?tab=integrations')}
            className="text-[11px] text-primary hover:underline"
          >
            {tInt('manage')}
          </button>
        </div>
        {gcalLoading ? (
          <div className="flex items-center gap-2 text-xs text-muted">
            <span className="w-3 h-3 border border-border-accent border-t-white/50 rounded-full animate-spin" />
          </div>
        ) : (
          <div className="space-y-1.5">
            {([['personal', personal], ['business', business]] as const).map(([type, connection]) => (
              <div key={type} className="flex items-center gap-2 text-sm">
                <CalendarDays size={13} className="text-muted shrink-0" />
                <span className="text-foreground/80 flex-1 min-w-0 truncate">{connection?.email ?? '—'}</span>
                <span className="deck-chip">{connection ? t('set') : t('missing')}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
