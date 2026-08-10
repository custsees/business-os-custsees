'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import {
  Search, Send, Bell, BellOff, AlertTriangle, Mail, CalendarDays,
  CheckSquare, MessagesSquare, MessageCircle, HardDrive, FileText,
  ShoppingBag, type LucideIcon,
} from 'lucide-react'
import { useToast } from '@/shared/components/toast'
import { usePushSubscription } from '@/features/notifications/hooks/usePushSubscription'
import { useGoogleCalendarConnections } from '@/features/calendar/hooks/useGoogleCalendarConnections'
import { LocalEventsCard } from '@/features/local-events/components/LocalEventsCard'
import { ActionSetupFlow, ConnectedActionsSection } from '@/features/custom-actions/components'
import { parseActionSetupContext } from '@/features/custom-actions/lib/setup-params'

/**
 * Integrations tab (PRP 25, phase 3). Moved, not rebuilt: Google Calendar and
 * Push come straight from `/settings` (same hooks, same behavior), Local
 * Events is the same component. Only the chrome around them — the channel
 * list, the app grid, search, and the backlog cards — is new.
 *
 * The hard rule this file exists to enforce: a card with an action button
 * must do something TODAY. Five real integrations next to a wall of fake
 * "Connect" buttons would be a promise, not a feature — so backlog cards
 * carry a badge and no button, visibly different from the real ones.
 */

function ChannelRow({
  icon: Icon, name, description, status,
}: { icon: LucideIcon; name: string; description: string; status: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border-subtle bg-card/40 px-4 py-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-card-hover">
        <Icon size={16} className="text-muted" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground/85">{name}</p>
        <p className="text-xs text-muted mt-0.5">{description}</p>
      </div>
      <div className="shrink-0">{status}</div>
    </div>
  )
}

function TelegramRow({ onCheckCredentials }: { onCheckCredentials: () => void }) {
  const t = useTranslations('capabilities.integrations')
  return (
    <ChannelRow
      icon={Send}
      name="Telegram"
      description={t('telegramDescription')}
      status={
        // Whether TELEGRAM_BOT_TOKEN is actually set lives on the daemon, not
        // here — asserting "configured" without checking would be exactly
        // the kind of claim this PRP's Credentials tab exists to replace.
        <button onClick={onCheckCredentials} className="deck-chip hover:border-border-accent transition-colors">
          {t('checkCredentials')}
        </button>
      }
    />
  )
}

function PushRow() {
  const t = useTranslations('settings.push')
  const tInt = useTranslations('capabilities.integrations')
  const { status, loading, subscribe, unsubscribe } = usePushSubscription()
  return (
    <ChannelRow
      icon={status === 'subscribed' ? Bell : BellOff}
      name={t('title')}
      description={t('subtitle')}
      status={
        status === 'unsupported' ? (
          <span className="flex items-center gap-1.5 text-xs text-muted">
            <BellOff size={13} /> {t('unsupported')}
          </span>
        ) : status === 'denied' ? (
          <span className="flex items-center gap-1.5 text-xs text-yellow-400/70">
            <AlertTriangle size={13} /> {t('denied')}
          </span>
        ) : status === 'loading' ? (
          <span className="text-xs text-muted">{t('checking')}</span>
        ) : (
          <button
            onClick={status === 'subscribed' ? unsubscribe : subscribe}
            disabled={loading}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-40 ${
              status === 'subscribed'
                ? 'bg-card-hover text-muted border border-border hover:bg-red-400/[0.08] hover:text-red-400/70 hover:border-red-400/20'
                : 'bg-violet-500/90 hover:bg-violet-500 text-foreground'
            }`}
          >
            {status === 'subscribed' ? t('disable') : t('enable')}
          </button>
        )
      }
    />
  )
}

function EmailRow() {
  const t = useTranslations('capabilities.integrations')
  return (
    <ChannelRow
      icon={Mail}
      name="Email"
      description={t('emailDescription')}
      status={<span className="deck-chip">{t('backlogBadge')}</span>}
    />
  )
}

function GoogleCalendarCard() {
  const t = useTranslations('settings.googleCalendar')
  const toast = useToast()
  const searchParams = useSearchParams()
  const { loading, personal, business, connect, disconnect } = useGoogleCalendarConnections()

  // Round-trip from the OAuth callback (`/api/calendar/oauth/{start,callback}`),
  // which redirects back here with the result — same pattern this card used
  // in `/settings` before PRP 25 moved it.
  useEffect(() => {
    const connected = searchParams.get('calendarConnected')
    const error = searchParams.get('calendarError')
    if (connected) {
      toast.success(t('connectedToast'))
    } else if (error) {
      const key = error === 'forbidden' ? 'errorForbidden'
        : error === 'access_denied' ? 'errorAccessDenied'
        : error === 'state_mismatch' ? 'errorStateMismatch'
        : 'errorGeneric'
      toast.error(t(key))
    }
  }, [searchParams, t, toast])

  return (
    <div className="titanium-panel rounded-2xl p-4 space-y-3">
      <div className="flex items-center gap-2">
        <CalendarDays size={16} className="text-muted" />
        <h3 className="text-sm font-semibold text-foreground/85">{t('title')}</h3>
      </div>
      <p className="text-xs text-muted -mt-2">{t('subtitle')}</p>
      {loading ? (
        <div className="flex items-center gap-2 text-xs text-muted">
          <span className="w-3 h-3 border border-border-accent border-t-white/50 rounded-full animate-spin" />
          {t('checking')}
        </div>
      ) : (
        ([['personal', personal, t('personalLabel')], ['business', business, t('businessLabel')]] as const).map(
          ([type, connection, label]) => (
            <div key={type} className="flex items-center justify-between">
              <div>
                <p className="text-sm text-foreground/75">{label}</p>
                <p className="text-xs text-muted mt-0.5">{connection?.email ?? t('notConnected')}</p>
              </div>
              <button
                onClick={async () => {
                  if (!connection) { connect(type); return }
                  const ok = await disconnect(type)
                  if (ok) toast.success(t('disconnectedToast'))
                  else toast.error(t('errorGeneric'))
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  connection
                    ? 'bg-card-hover text-muted border border-border hover:bg-red-400/[0.08] hover:text-red-400/70 hover:border-red-400/20'
                    : 'bg-violet-500/90 hover:bg-violet-500 text-foreground'
                }`}
              >
                {connection ? t('disconnect') : t('connect')}
              </button>
            </div>
          ),
        )
      )}
    </div>
  )
}

function TodoistCard() {
  const t = useTranslations('capabilities.integrations')
  return (
    <div className="titanium-panel rounded-2xl p-4 space-y-2">
      <div className="flex items-center gap-2">
        <CheckSquare size={16} className="text-muted" />
        <h3 className="text-sm font-semibold text-foreground/85">Todoist</h3>
      </div>
      <p className="text-xs text-muted">{t('todoistDescription')}</p>
      {/* Its token lives only in integrations/todoist/sync.py's own env — a
          standalone script, invisible to both the app and the daemon. No
          checkmark to show here without inventing one. */}
      <span className="deck-chip">{t('notCheckable')}</span>
    </div>
  )
}

interface BacklogEntry {
  id: string
  name: string
  icon: LucideIcon
  description: string
}

const BACKLOG: BacklogEntry[] = [
  { id: 'gmail', name: 'Gmail', icon: Mail, description: 'Leer y responder correo desde el chat.' },
  { id: 'slack', name: 'Slack', icon: MessagesSquare, description: 'Recibir y responder mensajes de un workspace.' },
  { id: 'whatsapp', name: 'WhatsApp', icon: MessageCircle, description: 'Canal de chat alterno a Telegram.' },
  { id: 'drive', name: 'Google Drive', icon: HardDrive, description: 'Buscar y leer archivos por descripción.' },
  { id: 'notion', name: 'Notion', icon: FileText, description: 'Leer y escribir páginas de una base de Notion.' },
  { id: 'shopify', name: 'Shopify', icon: ShoppingBag, description: 'Consultar pedidos e inventario de una tienda.' },
]

function BacklogCard({ entry }: { entry: BacklogEntry }) {
  const t = useTranslations('capabilities.integrations')
  const Icon = entry.icon
  return (
    <div className="titanium-panel rounded-2xl p-4 space-y-2 opacity-55">
      <div className="flex items-center gap-2">
        <Icon size={16} className="text-muted" />
        <h3 className="text-sm font-semibold text-foreground/75">{entry.name}</h3>
        <span className="deck-chip ml-auto">{t('backlogBadge')}</span>
      </div>
      <p className="text-xs text-muted">{entry.description}</p>
    </div>
  )
}

export function IntegrationsTab() {
  const t = useTranslations('capabilities.integrations')
  const router = useRouter()
  const searchParams = useSearchParams()
  const [q, setQ] = useState('')
  const [showActionHandoff, setShowActionHandoff] = useState(false)
  const [actionInventoryVersion, setActionInventoryVersion] = useState(0)
  const setupContext = useMemo(() => parseActionSetupContext(searchParams), [searchParams])

  useEffect(() => {
    if (searchParams.get('action') === 'setup') setShowActionHandoff(true)
  }, [searchParams])

  const needle = q.trim().toLowerCase()
  const backlogMatches = useMemo(
    () => BACKLOG.filter((b) => !needle || `${b.name} ${b.description}`.toLowerCase().includes(needle)),
    [needle],
  )
  // "Real" cards keep their own hooks/state, so filtering them out of the DOM
  // on every keystroke would drop live subscriptions — hide with CSS instead.
  const showGoogleCalendar = !needle || 'google calendar'.includes(needle)
  const showLocalEvents = !needle || 'eventos locales local events'.includes(needle)
  const showTodoist = !needle || 'todoist'.includes(needle)

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h2 className="text-xs uppercase tracking-widest text-muted font-semibold">{t('channelTitle')}</h2>
        <div className="space-y-2">
          <TelegramRow onCheckCredentials={() => router.push('/capabilities?tab=credentials')} />
          <PushRow />
          <EmailRow />
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xs uppercase tracking-widest text-muted font-semibold">{t('appTitle')}</h2>
          <label className="deck-search">
            <Search className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('searchPlaceholder')}
              className="w-full bg-transparent text-xs outline-none placeholder:text-muted"
              aria-label={t('searchPlaceholder')}
            />
          </label>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <ConnectedActionsSection key={actionInventoryVersion} onCreate={() => setShowActionHandoff(true)} />
          <div className={showGoogleCalendar ? '' : 'hidden'}><GoogleCalendarCard /></div>
          <div className={showLocalEvents ? '' : 'hidden'}><LocalEventsCard /></div>
          <div className={showTodoist ? '' : 'hidden'}><TodoistCard /></div>
          {backlogMatches.map((entry) => <BacklogCard key={entry.id} entry={entry} />)}
        </div>
        {showActionHandoff && <ActionSetupFlow initialContext={setupContext} onDone={() => {
          setShowActionHandoff(false)
          setActionInventoryVersion((version) => version + 1)
          if (setupContext.returnTo) {
            router.push(setupContext.returnTo)
            return
          }
          if (searchParams.get('action') === 'setup') router.replace('/capabilities?tab=integrations', { scroll: false })
        }} />}
      </section>
    </div>
  )
}
