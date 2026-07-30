'use client'
import { useEffect, useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { SessionsMonitor } from '@/features/activity/components'
import { AgentLogs } from '@/features/ops/components'
import { MessageSquare, Terminal, Activity } from 'lucide-react'

// Cron moved to /capabilities (PRP 25, phase 5) — Automations is
// configuration, not "what happened", so it doesn't belong here anymore.
// Sessions and Logs fold into /deck in the very next phase of the same PRP;
// this file is a deliberately short-lived intermediate shape.
type TabView = 'sessions' | 'logs'

function OpsTab({ active, onClick, icon: Icon, label }: { active: boolean; onClick: () => void; icon: typeof MessageSquare; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all duration-fast ease-out-expo ${
        active
          ? 'bg-primary/15 text-primary border border-primary/40 shadow-[0_0_20px_rgba(104,58,204,0.35),inset_0_1px_0_rgba(255,255,255,0.08)] -translate-y-px'
          : 'text-muted hover:text-foreground hover:bg-card-hover border border-transparent hover:border-border-subtle'
      }`}
    >
      <Icon size={14} strokeWidth={1.8} />
      {label}
    </button>
  )
}

function OpsContent() {
  const t = useTranslations('ops.page')
  const router = useRouter()
  const searchParams = useSearchParams()
  const viewParam = searchParams.get('view')
  const isCron = viewParam === 'cron'
  const initialView: TabView = viewParam === 'logs' ? 'logs' : 'sessions'
  const [tab, setTab] = useState<TabView>(initialView)

  // `?view=cron` is a bookmark from before PRP 25 — Automations lives in
  // Capabilities now, not here.
  useEffect(() => {
    if (isCron) router.replace('/capabilities?tab=automations')
  }, [isCron, router])

  if (isCron) return null

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="px-4 md:px-6 pt-6 pb-4 border-b border-border-subtle space-y-5">
        <div className="flex items-center gap-4">
          <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-primary/12 border border-primary/30 shadow-glow-purple">
            <Activity size={20} className="text-primary" strokeWidth={1.8} />
          </span>
          <div>
            <h1 className="font-sans text-3xl md:text-4xl font-bold tracking-tight leading-none bg-gradient-to-r from-foreground to-primary bg-clip-text text-transparent">
              {t('title')}
            </h1>
            <p className="text-[11px] text-muted mt-1 italic font-sans">{t('subtitle')}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <OpsTab active={tab === 'sessions'} onClick={() => setTab('sessions')} icon={MessageSquare} label={t('tabSessions')} />
          <OpsTab active={tab === 'logs'} onClick={() => setTab('logs')} icon={Terminal} label={t('tabAgentLogs')} />
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        {tab === 'sessions' ? <SessionsMonitor /> : <AgentLogs />}
      </div>
    </div>
  )
}

export default function OpsPage() {
  return (
    <Suspense>
      <OpsContent />
    </Suspense>
  )
}
