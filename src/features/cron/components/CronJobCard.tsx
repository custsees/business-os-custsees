'use client'
import { useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { Play, Pause, RotateCw, ChevronDown, ChevronUp, AlertCircle, CheckCircle2, FileText, Loader2, Pencil, Trash2 } from 'lucide-react'
import type { CronJob, CronJobInput, CronRun } from '../hooks/useCronJobs'
import { cronLabel } from '@/shared/constants/cron-taxonomy'
import type { Locale } from '@/i18n/config'
import { LOCALE_TAG } from '@/i18n/config'

type MutationOutcome = { ok: true } | { ok: false; error: string }

interface CronJobCardProps {
  job: CronJob
  history?: CronRun[]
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

export function CronJobCard({ job, history, onAction, onUpdate, onDelete }: CronJobCardProps) {
  const t = useTranslations('ops.cronJobs')
  const locale = useLocale() as Locale
  const [showHistory, setShowHistory] = useState(false)
  const [showPrompt, setShowPrompt] = useState(false)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [form, setForm] = useState(() => ({ label: job.label ?? cronLabel(job.id), schedule: job.schedule, prompt: job.prompt }))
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

  const openEdit = () => {
    setForm({ label, schedule: job.schedule, prompt: job.prompt })
    setSaveError(null)
    setEditing(true)
  }

  const handleSave = async () => {
    setSaving(true)
    setSaveError(null)
    const result = await onUpdate(job.id, { label: form.label, schedule: form.schedule, prompt: form.prompt })
    setSaving(false)
    if (!result.ok) {
      setSaveError(result.error)
      return
    }
    setEditing(false)
  }

  const handleDelete = async () => {
    if (!window.confirm(t('confirmDelete', { label }))) return
    const result = await onDelete(job.id)
    if (!result.ok) setSaveError(result.error)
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

      {/* Edit form */}
      {editing && (
        <div className="space-y-2.5 pt-1 border-t border-blue-400/10">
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
          {saveError && <p className="text-[11px] text-red-400/80">{saveError}</p>}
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
        </div>
      )}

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
