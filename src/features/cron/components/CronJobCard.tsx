'use client'
import { useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { Play, Pause, RotateCw, ChevronDown, ChevronUp, AlertCircle, CheckCircle2, FileText, Loader2, Pencil, Trash2, Send, Bot } from 'lucide-react'
import type { CronJob, CronJobInput, CronRun, TelegramConfig, TelegramDestination, TelegramTarget } from '../hooks/useCronJobs'
import type { AgentDetail } from '@/features/agents-admin/hooks/useAgentFleet'
import { cronLabel } from '@/shared/constants/cron-taxonomy'
import type { Locale } from '@/i18n/config'
import { LOCALE_TAG } from '@/i18n/config'
import { Modal } from '@/shared/components/Modal'
import { useToast } from '@/shared/components/toast'

type MutationOutcome = { ok: true } | { ok: false; error: string }

interface CronJobCardProps {
  job: CronJob
  history?: CronRun[]
  agents: AgentDetail[]
  onAction: (id: string, action: 'run' | 'pause' | 'resume') => void
  onUpdate: (id: string, patch: Partial<CronJobInput>) => Promise<MutationOutcome>
  onDelete: (id: string) => Promise<MutationOutcome>
}

// EXAMPLE/ILLUSTRATIVE schedules only — a fresh clone replaces these with its own
// cron ids (see cron-taxonomy.ts), so they're not translated live product chrome.
function formatCron(schedule: string): string {
  if (schedule === '45 3 * * *') return 'Daily 3:45 AM'
  if (schedule === '0 6 * * *') return 'Daily 6:00 AM'
  if (schedule === '0 2 * * 0') return 'Sun 2:00 AM'
  if (schedule === '0 1 * * 1') return 'Mon 1:00 AM'
  if (schedule === '0 */4 * * *') return 'Every 4h'
  if (schedule === '0 */6 * * *') return 'Every 6h'
  return schedule
}

type CronT = (key: string, vars?: Record<string, string | number | Date>) => string

// next_run/last_run/run.created_at all arrive as ISO 8601 strings from the
// daemon (croner's Date#toISOString()) — never epoch-seconds. Do not `* 1000`.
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
      className="w-full text-left bg-card/40 hover:bg-card rounded-lg p-2 transition-colors"
    >
      <div className="flex items-center gap-2">
        {isError ? (
          <AlertCircle size={10} className="text-red-400/60 shrink-0" />
        ) : (
          <CheckCircle2 size={10} className="text-emerald-400/60 shrink-0" />
        )}
        <span className="text-[10px] text-muted shrink-0">
          {formatTimestamp(t, locale, run.created_at)}
        </span>
        {!expanded && (
          <span className="text-[10px] text-muted/70 truncate">{preview}</span>
        )}
      </div>
      {expanded && content && (
        <div className="mt-2 text-[11px] text-muted/80 font-mono break-words whitespace-pre-wrap max-h-60 overflow-y-auto">
          {content}
        </div>
      )}
    </button>
  )
}

// Mismo regex que el schema del daemon (telegramTargetSchema.chatId).
const CHAT_ID_RE = /^-?\d+$/

function isTarget(dest: TelegramDestination): dest is TelegramTarget {
  return typeof dest === 'object'
}

// Estado de entrega derivado de job.telegram (lista ya normalizada por el
// daemon). Soportamos un solo grupo en la UI; si el job trae varios targets
// (editado a mano en crons.json), mostramos el primero.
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

// Construye el valor `telegram` que el daemon acepta. Sin destinos ⇒ false
// (el daemon rechaza el array vacío). Un target sin threadId válido va sin él.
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

// Fleet default (etiquetado "(por defecto)" en el selector) — se guarda su id
// concreto en el form para no tener que representar "sin agentId" en el UI.
function defaultAgentId(agents: AgentDetail[]): string {
  return agents.find((a) => a.default)?.id ?? agents[0]?.id ?? ''
}

export function CronJobCard({ job, history, agents, onAction, onUpdate, onDelete }: CronJobCardProps) {
  const t = useTranslations('ops.cronJobs')
  const locale = useLocale() as Locale
  const toast = useToast()
  const [showHistory, setShowHistory] = useState(false)
  const [showPrompt, setShowPrompt] = useState(false)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [form, setForm] = useState(() => ({
    label: job.label ?? cronLabel(job.id),
    schedule: job.schedule,
    prompt: job.prompt,
    agentId: job.agentId ?? defaultAgentId(agents),
    ...deriveDelivery(job.telegram),
  }))
  const isPaused = job.status === 'paused'
  const isRunning = job.status === 'running'
  // job.label (crons.json) wins when set; CRON_LABELS covers the 2 built-in
  // example jobs that predate the label field; raw id is the last resort.
  const label = job.label ?? cronLabel(job.id)
  const lastResult = job.last_result
    ? job.last_result.length > 120
      ? job.last_result.slice(0, 120) + '...'
      : job.last_result
    : null

  const hasHistory = history && history.length > 0
  // Agente que corre este job hoy (para el badge fuera de edición).
  const currentAgent = agents.find((a) => a.id === (job.agentId ?? defaultAgentId(agents)))
  const selectedAgent = agents.find((a) => a.id === form.agentId)

  const openEdit = () => {
    setForm({
      label,
      schedule: job.schedule,
      prompt: job.prompt,
      agentId: job.agentId ?? defaultAgentId(agents),
      ...deriveDelivery(job.telegram),
    })
    setSaveError(null)
    setEditing(true)
  }

  const chatIdInvalid = form.tgGroup && form.tgChatId.trim() !== '' && !CHAT_ID_RE.test(form.tgChatId.trim())

  const handleSave = async () => {
    // Validación cliente en paralelo a la del daemon: evita un round-trip para
    // el error más común (chat id no numérico).
    if (chatIdInvalid) {
      setSaveError(t('deliveryChatIdInvalid'))
      return
    }
    setSaving(true)
    setSaveError(null)
    const result = await onUpdate(job.id, {
      label: form.label,
      schedule: form.schedule,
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
    setEditing(false)
  }

  const handleDelete = async () => {
    if (!window.confirm(t('confirmDelete', { label }))) return
    const result = await onDelete(job.id)
    if (!result.ok) {
      setSaveError(result.error)
      return
    }
    toast.success(t('toastDeleted'))
  }

  return (
    <div className="bg-card backdrop-blur-xl border border-border rounded-xl p-4 space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span
            className={`w-2 h-2 rounded-full ${
              isPaused ? 'bg-yellow-400/80' : isRunning ? 'bg-blue-400 animate-pulse' : 'bg-emerald-400 animate-pulse'
            }`}
          />
          <h3 className="text-sm font-medium text-foreground/85">{label}</h3>
        </div>
        <span
          className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
            isPaused
              ? 'bg-yellow-400/10 text-yellow-400/80'
              : isRunning
                ? 'bg-blue-400/10 text-blue-400/80'
                : 'bg-emerald-400/10 text-emerald-400/80'
          }`}
        >
          {isPaused ? t('paused') : isRunning ? t('running') : t('active')}
        </span>
      </div>

      {/* Schedule + timing */}
      <div className="grid grid-cols-3 gap-2 text-[11px]">
        <div>
          <p className="text-muted/80">{t('schedule')}</p>
          <p className="text-foreground/70 font-mono">{formatCron(job.schedule)}</p>
        </div>
        <div>
          <p className="text-muted/80">{t('lastRun')}</p>
          <p className="text-foreground/70">{formatTimestamp(t, locale, job.last_run)}</p>
        </div>
        <div>
          <p className="text-muted/80">{t('nextRun')}</p>
          <p className="text-foreground/70">{isPaused || !job.next_run ? '\u2014' : formatNextRun(t, locale, job.next_run)}</p>
        </div>
      </div>

      {/* Agent + Telegram delivery badges */}
      {(currentAgent || (job.telegram && job.telegram.length > 0)) && (
        <div className="flex items-center flex-wrap gap-1.5">
          {currentAgent && (
            <span className="flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-md bg-primary/10 text-primary/80">
              <Bot size={10} />
              {currentAgent.name}
            </span>
          )}
          {job.telegram && job.telegram.length > 0 && (
            <>
              <Send size={11} className="text-muted/60 shrink-0" />
              {job.telegram.includes('allowlist') && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-sky-400/10 text-sky-400/80">
                  {t('deliveryBadgeDm')}
                </span>
              )}
              {job.telegram.filter(isTarget).map((target, i) => (
                <span key={i} className="text-[10px] px-1.5 py-0.5 rounded-md bg-indigo-400/10 text-indigo-400/80">
                  {target.threadId != null
                    ? t('deliveryBadgeTopic', { n: target.threadId })
                    : t('deliveryBadgeGroup')}
                </span>
              ))}
            </>
          )}
        </div>
      )}

      {/* Last result */}
      {lastResult && (
        <div className="text-[11px] text-muted/80 bg-card/60 rounded-lg p-2 font-mono break-words max-h-20 overflow-y-auto">
          {lastResult}
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center gap-2 pt-1">
        <button
          onClick={() => onAction(job.id, 'run')}
          disabled={isRunning}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium bg-card-hover hover:bg-card-active text-muted hover:text-foreground/85 transition-colors disabled:opacity-50 disabled:pointer-events-none"
        >
          {isRunning ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />}
          {isRunning ? t('running') : t('runNow')}
        </button>
        <button
          onClick={() => onAction(job.id, isPaused ? 'resume' : 'pause')}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium bg-card-hover hover:bg-card-active text-muted hover:text-foreground/85 transition-colors"
        >
          {isPaused ? <RotateCw size={12} /> : <Pause size={12} />}
          {isPaused ? t('resume') : t('pause')}
        </button>
        <button
          onClick={() => setShowPrompt(!showPrompt)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
            showPrompt
              ? 'bg-blue-500/15 text-blue-400/80 hover:bg-blue-500/20'
              : 'bg-card-hover hover:bg-card-active text-muted hover:text-foreground/85'
          }`}
        >
          <FileText size={12} />
          {t('promptToggle')}
        </button>
        <button
          onClick={() => (editing ? setEditing(false) : openEdit())}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
            editing
              ? 'bg-blue-500/15 text-blue-400/80 hover:bg-blue-500/20'
              : 'bg-card-hover hover:bg-card-active text-muted hover:text-foreground/85'
          }`}
        >
          <Pencil size={12} />
          {t('edit')}
        </button>
        <button
          onClick={handleDelete}
          className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-medium bg-card-hover hover:bg-red-500/15 text-muted hover:text-red-400/85 transition-colors"
          title={t('delete')}
          aria-label={t('delete')}
        >
          <Trash2 size={12} />
        </button>

        {hasHistory && (
          <button
            onClick={() => setShowHistory(!showHistory)}
            className="ml-auto flex items-center gap-1 px-2 py-1.5 rounded-lg text-[10px] text-muted/80 hover:text-foreground/70 transition-colors"
          >
            {t('runsCount', { n: history.length })}
            {showHistory ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
          </button>
        )}
      </div>

      {/* Edit modal */}
      <Modal
        open={editing}
        onClose={() => setEditing(false)}
        title={t('editTitle')}
        footer={
          <div className="flex items-center gap-2">
            <button
              onClick={handleSave}
              disabled={saving || !form.schedule.trim() || !form.prompt.trim()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium bg-primary/15 text-primary hover:bg-primary/20 transition-colors disabled:opacity-50 disabled:pointer-events-none"
            >
              {saving && <Loader2 size={12} className="animate-spin" />}
              {t('save')}
            </button>
            <button
              onClick={() => setEditing(false)}
              className="px-3 py-1.5 rounded-lg text-[11px] font-medium text-muted hover:text-foreground/85 transition-colors"
            >
              {t('cancel')}
            </button>
          </div>
        }
      >
        <div>
          <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldLabel')}</label>
          <input
            type="text"
            value={form.label}
            onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
            className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
          />
        </div>
        <div>
          <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldSchedule')}</label>
          <input
            type="text"
            value={form.schedule}
            onChange={(e) => setForm((f) => ({ ...f, schedule: e.target.value }))}
            placeholder="* * * * *"
            className="mt-1 w-full text-[11px] font-mono bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
          />
        </div>
        <div>
          <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldPrompt')}</label>
          <textarea
            value={form.prompt}
            onChange={(e) => setForm((f) => ({ ...f, prompt: e.target.value }))}
            rows={4}
            className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 font-mono resize-y focus:outline-none focus:ring-1 focus:ring-primary/50"
          />
        </div>

        {/* Agente que corre el job — skills/tools son del agente (solo lectura aquí) */}
        {agents.length > 0 && (
          <div className="space-y-2 pt-1 border-t border-blue-400/10">
            <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('fieldAgent')}</label>
            <select
              value={form.agentId}
              onChange={(e) => setForm((f) => ({ ...f, agentId: e.target.value }))}
              className="mt-1 w-full text-[11px] bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}{a.default ? ` (${t('agentDefaultOption')})` : ''}
                </option>
              ))}
            </select>
            {selectedAgent && (
              <div className="space-y-1.5 pt-1">
                {selectedAgent.skills && selectedAgent.skills.length > 0 && (
                  <div>
                    <p className="text-[9.5px] text-muted/60 uppercase tracking-wider">{t('agentSkills')}</p>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {selectedAgent.skills.map((skill) => (
                        <span key={skill} className="text-[10px] px-1.5 py-0.5 rounded-full bg-card-hover text-muted/80 font-mono">
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {selectedAgent.effectiveAllowedTools.length > 0 && (
                  <div>
                    <p className="text-[9.5px] text-muted/60 uppercase tracking-wider">{t('agentTools')}</p>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {selectedAgent.effectiveAllowedTools.map((tool) => (
                        <span key={tool} className="text-[10px] px-1.5 py-0.5 rounded-full bg-card-hover text-muted/80 font-mono">
                          {tool.replace('mcp__business-os__', '')}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Telegram delivery */}
        <div className="space-y-2 pt-1 border-t border-blue-400/10">
          <label className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('deliveryTitle')}</label>
          <label className="flex items-center gap-2 text-[11px] text-foreground/75 cursor-pointer">
            <input
              type="checkbox"
              checked={form.tgAllowlist}
              onChange={(e) => setForm((f) => ({ ...f, tgAllowlist: e.target.checked }))}
              className="accent-primary"
            />
            {t('deliveryAllowlist')}
          </label>
          <label className="flex items-center gap-2 text-[11px] text-foreground/75 cursor-pointer">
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
                <label className="text-[10px] text-muted/70">{t('deliveryChatId')}</label>
                <input
                  type="text"
                  value={form.tgChatId}
                  onChange={(e) => setForm((f) => ({ ...f, tgChatId: e.target.value }))}
                  placeholder={t('deliveryChatIdPlaceholder')}
                  className={`mt-1 w-full text-[11px] font-mono bg-card/60 border rounded-lg px-2.5 py-1.5 text-foreground/85 focus:outline-none focus:ring-1 ${
                    chatIdInvalid ? 'border-red-400/50 focus:ring-red-400/50' : 'border-border-subtle focus:ring-primary/50'
                  }`}
                />
              </div>
              <div>
                <label className="text-[10px] text-muted/70">{t('deliveryThreadId')}</label>
                <input
                  type="number"
                  min={1}
                  value={form.tgThreadId}
                  onChange={(e) => setForm((f) => ({ ...f, tgThreadId: e.target.value }))}
                  placeholder={t('deliveryThreadIdPlaceholder')}
                  className="mt-1 w-full text-[11px] font-mono bg-card/60 border border-border-subtle rounded-lg px-2.5 py-1.5 text-foreground/85 focus:outline-none focus:ring-1 focus:ring-primary/50"
                />
              </div>
            </div>
          )}
        </div>

        {saveError && <p className="text-[11px] text-red-400/80">{saveError}</p>}
      </Modal>

      {/* Prompt */}
      {showPrompt && job.prompt && (
        <div className="space-y-2 pt-1 border-t border-blue-400/10">
          <p className="text-[10px] text-blue-400/50 font-medium uppercase tracking-wider">{t('jobPrompt')}</p>
          <div className="text-[11px] text-muted bg-card/60 rounded-lg p-3 font-mono break-words whitespace-pre-wrap max-h-80 overflow-y-auto leading-relaxed">
            {job.prompt}
          </div>
        </div>
      )}

      {/* History */}
      {showHistory && hasHistory && (
        <div className="space-y-1 pt-1 border-t border-border-subtle">
          {history.slice(0, 10).map((run) => (
            <HistoryItem key={run.id} run={run} />
          ))}
          {history.length > 10 && (
            <p className="text-[10px] text-muted/60 text-center pt-1">
              {t('olderRuns', { n: history.length - 10 })}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
