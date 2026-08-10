'use client'

import { useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { Play, Pause, RotateCw, AlertCircle, CheckCircle2, FileText, Loader2, Pencil, Trash2, Send, Bot, Clock, Code, History } from 'lucide-react'
import type { CronJob, CronJobInput, CronRun, TelegramConfig, TelegramDestination, TelegramTarget } from '../hooks/useCronJobs'
import type { AgentDetail } from '@/features/agents-admin/hooks/useAgentFleet'
import { cronLabel } from '@/shared/constants/cron-taxonomy'
import type { Locale } from '@/i18n/config'
import { LOCALE_TAG } from '@/i18n/config'
import { Modal } from '@/shared/components/Modal'
import { useToast } from '@/shared/components/toast'
import { ScheduleBuilder } from './ScheduleBuilder'
import { parseScheduleExpression, scheduleExpression } from '../lib/schedule-builder'

type MutationOutcome = { ok: true } | { ok: false; error: string }

interface CronJobDetailModalProps {
  job: CronJob
  history?: CronRun[]
  agents: AgentDetail[]
  onClose: () => void
  onAction: (id: string, action: 'run' | 'pause' | 'resume') => void
  onUpdate: (id: string, patch: Partial<CronJobInput>) => Promise<MutationOutcome>
  onDelete: (id: string) => Promise<MutationOutcome>
  timeZone?: string | null
}

const CHAT_ID_RE = /^-?\d+$/

function isTarget(dest: TelegramDestination): dest is TelegramTarget {
  return typeof dest === 'object'
}

type DeliveryForm = { tgAllowlist: boolean; tgGroup: boolean; tgChatId: string; tgThreadId: string }

function deriveDelivery(destinations: TelegramDestination[] | undefined): DeliveryForm {
  const dests = destinations ?? []
  const target = dests.find(isTarget)
  return {
    tgAllowlist: dests.includes('allowlist'),
    tgGroup: Boolean(target),
    tgChatId: target?.chatId ?? '',
    tgThreadId: target?.threadId != null ? String(target.threadId) : '',
  }
}

function buildTelegramConfig(f: DeliveryForm): TelegramConfig {
  const dests: TelegramDestination[] = []
  if (f.tgAllowlist) dests.push('allowlist')
  if (f.tgGroup && f.tgChatId.trim()) {
    const target: TelegramTarget = { chatId: f.tgChatId.trim() }
    const thread = Number.parseInt(f.tgThreadId, 10)
    if (f.tgThreadId.trim() && Number.isInteger(thread) && thread > 0) target.threadId = thread
    dests.push(target)
  }
  return dests.length ? dests : false
}

function defaultAgentId(agents: AgentDetail[]): string {
  return agents.find((a) => a.default)?.id ?? agents[0]?.id ?? ''
}

type CronT = (key: string, vars?: Record<string, string | number | Date>) => string

function formatTimestamp(t: CronT, locale: Locale, iso: string | null): string {
  if (!iso) return t('never')
  const d = new Date(iso)
  const now = Date.now()
  const diff = now - d.getTime()

  if (diff < 60_000) return t('justNow')
  if (diff < 3_600_000) return t('minutesAgo', { n: Math.floor(diff / 60_000) })
  if (diff < 86_400_000) return t('hoursAgo', { n: Math.floor(diff / 3_600_000) })
  return d.toLocaleDateString(LOCALE_TAG[locale], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function formatNextRun(t: CronT, locale: Locale, iso: string): string {
  const d = new Date(iso)
  const now = Date.now()
  const diff = d.getTime() - now

  if (diff < 0) return t('overdue')
  if (diff < 60_000) return t('inLessThan1m')
  if (diff < 3_600_000) return t('inMinutes', { n: Math.floor(diff / 60_000) })
  if (diff < 86_400_000) return t('inHours', { n: Math.floor(diff / 3_600_000) })
  return d.toLocaleDateString(LOCALE_TAG[locale], { weekday: 'short', hour: '2-digit', minute: '2-digit' })
}

function HistoryItem({ run }: { run: CronRun }) {
  const t = useTranslations('ops.cronJobs')
  const locale = useLocale() as Locale
  const [expanded, setExpanded] = useState(false)
  const isError = run.status === 'error'
  const content = isError ? run.error : run.response
  const preview = content
    ? content.length > 80
      ? content.slice(0, 80) + '...'
      : content
    : t('noOutput')

  return (
    <button
      onClick={() => setExpanded(!expanded)}
      className="w-full text-left bg-card/40 hover:bg-card rounded-lg p-2 transition-colors border border-border-subtle/50"
    >
      <div className="flex items-center gap-2">
        {isError ? (
          <AlertCircle size={12} className="text-red-400 shrink-0" />
        ) : (
          <CheckCircle2 size={12} className="text-emerald-400 shrink-0" />
        )}
        <span className="text-[10px] text-muted shrink-0">
          {formatTimestamp(t, locale, run.created_at)}
        </span>
        {!expanded && (
          <span className="text-[10px] text-muted/80 truncate">{preview}</span>
        )}
      </div>
      {expanded && content && (
        <div className="mt-2 text-[11px] text-foreground/80 font-mono break-words whitespace-pre-wrap max-h-60 overflow-y-auto bg-card-hover/50 p-2 rounded border border-border-subtle">
          {content}
        </div>
      )}
    </button>
  )
}

export function CronJobDetailModal({
  job,
  history,
  agents,
  onClose,
  onAction,
  onUpdate,
  onDelete,
  timeZone,
}: CronJobDetailModalProps) {
  const t = useTranslations('ops.cronJobs')
  const locale = useLocale() as Locale
  const toast = useToast()

  const [mode, setMode] = useState<'view' | 'edit'>('view')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const label = job.label ?? cronLabel(job.id)
  const isPaused = job.status === 'paused'
  const isRunning = job.status === 'running'
  const currentAgent = agents.find((a) => a.id === (job.agentId ?? defaultAgentId(agents)))

  const [form, setForm] = useState(() => ({
    label,
    schedule: job.schedule,
    prompt: job.prompt,
    agentId: job.agentId ?? defaultAgentId(agents),
    ...deriveDelivery(job.telegram),
  }))
  const [scheduleDraft, setScheduleDraft] = useState(() => parseScheduleExpression(job.schedule))

  const selectedAgent = agents.find((a) => a.id === form.agentId)
  const chatIdInvalid = form.tgGroup && form.tgChatId.trim() !== '' && !CHAT_ID_RE.test(form.tgChatId.trim())

  const handleSave = async () => {
    if (chatIdInvalid) {
      setSaveError(t('deliveryChatIdInvalid'))
      return
    }
    setSaving(true)
    setSaveError(null)
    const result = await onUpdate(job.id, {
      label: form.label,
      schedule: scheduleExpression(scheduleDraft) ?? form.schedule,
      prompt: form.prompt,
      telegram: buildTelegramConfig(form),
      ...(agents.length > 0 && { agentId: form.agentId }),
    })
    setSaving(false)
    if (!result.ok) {
      setSaveError(result.error)
      return
    }
    toast.success(t('toastSaved'))
    setMode('view')
  }

  const handleDelete = async () => {
    if (!window.confirm(t('confirmDelete', { label }))) return
    const result = await onDelete(job.id)
    if (!result.ok) {
      setSaveError(result.error)
      return
    }
    toast.success(t('toastDeleted'))
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={mode === 'edit' ? `${t('editTitle')}: ${label}` : label}
      footer={
        mode === 'edit' ? (
          <div className="flex items-center gap-2">
            <button
              onClick={handleSave}
              disabled={saving || !scheduleExpression(scheduleDraft) || !form.prompt.trim()}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {saving && <Loader2 size={12} className="animate-spin" />}
              {t('save')}
            </button>
            <button
              onClick={() => setMode('view')}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-muted hover:text-foreground transition-colors"
            >
              {t('cancel')}
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between w-full gap-2">
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => onAction(job.id, 'run')}
                disabled={isRunning}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-card-hover hover:bg-card-active text-foreground transition-colors disabled:opacity-50"
              >
                {isRunning ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />}
                {isRunning ? t('running') : t('runNow')}
              </button>
              <button
                onClick={() => onAction(job.id, isPaused ? 'resume' : 'pause')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-card-hover hover:bg-card-active text-foreground transition-colors"
              >
                {isPaused ? <RotateCw size={12} /> : <Pause size={12} />}
                {isPaused ? t('resume') : t('pause')}
              </button>
              <button
                onClick={handleDelete}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-red-400 hover:bg-red-500/10 transition-colors"
              >
                <Trash2 size={12} />
                {t('delete')}
              </button>
            </div>
            <button
              onClick={() => setMode('edit')}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-primary/15 text-primary hover:bg-primary/25 transition-colors"
            >
              <Pencil size={12} />
              {t('edit')}
            </button>
          </div>
        )
      }
    >
      <div className="space-y-4">
        {/* Header Badges */}
        <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-border-subtle">
          <span className={`deck-chip ${isPaused ? 'deck-chip-demo' : ''}`}>
            {isPaused ? t('paused') : isRunning ? t('running') : t('active')}
          </span>
          <span className="deck-chip font-mono">{job.schedule}</span>
          {currentAgent && (
            <span className="deck-chip flex items-center gap-1">
              <Bot size={10} className="text-primary" />
              {currentAgent.name}
            </span>
          )}
          {job.telegram && job.telegram.length > 0 && (
            <span className="deck-chip flex items-center gap-1">
              <Send size={10} className="text-sky-400" />
              {job.telegram.includes('allowlist') ? t('deliveryBadgeDm') : t('deliveryBadgeGroup')}
            </span>
          )}
          {job.connectedAction && <a href={`/capabilities?tab=integrations&action=${encodeURIComponent(job.connectedAction.id)}`} className="deck-chip text-primary hover:underline">{t('connectedActionState', { name: job.connectedAction.name, state: t(`connectedActionStates.${job.connectedAction.state}`) })}</a>}
        </div>

        {saveError && <p className="text-xs text-red-400 bg-red-500/10 p-2.5 rounded-lg border border-red-500/20">{saveError}</p>}

        {mode === 'view' ? (
          <div className="space-y-4 text-xs">
            {/* Timing Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 rounded-lg bg-card-hover/50 border border-border-subtle">
              <div>
                <span className="text-[10px] text-muted uppercase font-medium">{t('schedule')}</span>
                <p className="font-mono font-medium text-foreground mt-0.5">{job.schedule}</p>
              </div>
              <div>
                <span className="text-[10px] text-muted uppercase font-medium">{t('lastRun')}</span>
                <p className="text-foreground mt-0.5">{formatTimestamp(t, locale, job.last_run)}</p>
              </div>
              <div>
                <span className="text-[10px] text-muted uppercase font-medium">{t('nextRun')}</span>
                <p className="text-foreground mt-0.5">{isPaused || !job.next_run ? '—' : formatNextRun(t, locale, job.next_run)}</p>
              </div>
            </div>

            {/* Prompt */}
            <div>
              <h3 className="deck-card-title mb-1.5 flex items-center gap-1.5">
                <Code className="size-3.5 text-primary" /> Prompt del agente
              </h3>
              <div className="cerebro-md max-h-56 overflow-y-auto rounded-lg border border-border-subtle bg-card-hover/50 p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap">
                {job.prompt}
              </div>
            </div>

            {/* Last result snippet if present */}
            {job.last_result && (
              <div>
                <h3 className="deck-card-title mb-1.5 flex items-center gap-1.5">
                  <FileText className="size-3.5 text-primary" /> Último resultado
                </h3>
                <div className="text-[11px] font-mono text-muted bg-card-hover/40 rounded-lg p-3 max-h-32 overflow-y-auto whitespace-pre-wrap border border-border-subtle">
                  {job.last_result}
                </div>
              </div>
            )}

            {/* Execution History */}
            {history && history.length > 0 && (
              <div>
                <h3 className="deck-card-title mb-1.5 flex items-center gap-1.5">
                  <History className="size-3.5 text-primary" /> Historial de ejecuciones ({history.length})
                </h3>
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {history.slice(0, 10).map((run) => (
                    <HistoryItem key={run.id} run={run} />
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* EDIT MODE FORM */
          <div className="space-y-3">
            <div>
              <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('fieldLabel')}</label>
              <input
                type="text"
                value={form.label}
                onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                className="mt-1 w-full text-xs bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            <ScheduleBuilder value={scheduleDraft} onChange={setScheduleDraft} timeZone={timeZone} />

            <div>
              <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('fieldPrompt')}</label>
              <textarea
                value={form.prompt}
                onChange={(e) => setForm((f) => ({ ...f, prompt: e.target.value }))}
                rows={5}
                className="mt-1 w-full text-xs bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground font-mono leading-relaxed focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            {agents.length > 0 && (
              <div>
                <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('fieldAgent')}</label>
                <select
                  value={form.agentId}
                  onChange={(e) => setForm((f) => ({ ...f, agentId: e.target.value }))}
                  className="mt-1 w-full text-xs bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}{a.default ? ` (${t('agentDefaultOption')})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-2 pt-1 border-t border-border-subtle">
              <label className="text-[10px] text-primary font-medium uppercase tracking-wider">{t('deliveryTitle')}</label>
              <label className="flex items-center gap-2 text-xs text-foreground/80 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.tgAllowlist}
                  onChange={(e) => setForm((f) => ({ ...f, tgAllowlist: e.target.checked }))}
                  className="accent-primary"
                />
                {t('deliveryAllowlist')}
              </label>
              <label className="flex items-center gap-2 text-xs text-foreground/80 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.tgGroup}
                  onChange={(e) => setForm((f) => ({ ...f, tgGroup: e.target.checked }))}
                  className="accent-primary"
                />
                {t('deliveryGroup')}
              </label>
              {form.tgGroup && (
                <div className="grid grid-cols-2 gap-2 pl-6">
                  <div>
                    <label className="text-[10px] text-muted">{t('deliveryChatId')}</label>
                    <input
                      type="text"
                      value={form.tgChatId}
                      onChange={(e) => setForm((f) => ({ ...f, tgChatId: e.target.value }))}
                      placeholder={t('deliveryChatIdPlaceholder')}
                      className={`mt-1 w-full text-xs font-mono bg-card/60 border rounded-lg px-2.5 py-1.5 text-foreground focus:outline-none ${
                        chatIdInvalid ? 'border-red-400' : 'border-border-subtle focus:ring-1 focus:ring-primary'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-muted">{t('deliveryThreadId')}</label>
                    <input
                      type="number"
                      min={1}
                      value={form.tgThreadId}
                      onChange={(e) => setForm((f) => ({ ...f, tgThreadId: e.target.value }))}
                      placeholder={t('deliveryThreadIdPlaceholder')}
                      className="mt-1 w-full text-xs font-mono bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
