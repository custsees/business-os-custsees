'use client'
import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Newspaper, Plus, Trash2, Save } from 'lucide-react'
import { useLocalEventSources } from '../hooks/useLocalEventSources'
import { useLocalEventPreferences } from '../hooks/useLocalEventPreferences'
import { useToast } from '@/shared/components/toast'

function parseCsv(value: string): string[] {
  return value.split(',').map((s) => s.trim()).filter(Boolean)
}

function parseAges(value: string): number[] {
  return parseCsv(value).map((s) => parseInt(s, 10)).filter((n) => Number.isFinite(n) && n >= 0)
}

export function LocalEventsCard() {
  const t = useTranslations('settings.localEvents')
  const tCommon = useTranslations('common')
  const toast = useToast()
  const { loading: sourcesLoading, sources, addSource, toggleSource, removeSource } = useLocalEventSources()
  const { loading: prefsLoading, preferences, save } = useLocalEventPreferences()

  const [newUrl, setNewUrl] = useState('')
  const [newLabel, setNewLabel] = useState('')
  const [addingSource, setAddingSource] = useState(false)
  const [sourceError, setSourceError] = useState<string | null>(null)

  const [location, setLocation] = useState('')
  const [interests, setInterests] = useState('')
  const [ages, setAges] = useState('')
  const [notes, setNotes] = useState('')
  const [prefsLoaded, setPrefsLoaded] = useState(false)
  const [savingPrefs, setSavingPrefs] = useState(false)
  const [prefsMsg, setPrefsMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  if (!prefsLoading && !prefsLoaded) {
    setLocation(preferences.location)
    setInterests(preferences.interests.join(', '))
    setAges(preferences.ages.join(', '))
    setNotes(preferences.notes)
    setPrefsLoaded(true)
  }

  const handleAddSource = async () => {
    if (!newUrl.trim()) return
    setAddingSource(true)
    setSourceError(null)
    try {
      await addSource(newUrl.trim(), newLabel.trim() || undefined)
      setNewUrl('')
      setNewLabel('')
      toast.success(tCommon('toast.saved'))
    } catch (err) {
      setSourceError(err instanceof Error ? err.message : t('addError'))
    } finally {
      setAddingSource(false)
    }
  }

  const handleSavePreferences = async () => {
    setSavingPrefs(true)
    setPrefsMsg(null)
    try {
      await save({ location, interests: parseCsv(interests), ages: parseAges(ages), notes })
      toast.success(t('saved'))
    } catch (err) {
      setPrefsMsg({ type: 'error', text: err instanceof Error ? err.message : t('error') })
    } finally {
      setSavingPrefs(false)
    }
  }

  return (
    <section className="solid-card overflow-hidden">
      <div className="px-5 py-4 border-b border-border-subtle">
        <div className="flex items-center gap-2">
          <Newspaper size={16} className="text-muted" />
          <h2 className="text-sm font-semibold text-foreground/85">{t('title')}</h2>
        </div>
        <p className="text-xs text-muted/80 mt-1">{t('subtitle')}</p>
      </div>

      <div className="p-5 space-y-5">
        {/* Sources */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted">{t('sourcesTitle')}</p>

          {sourceError && (
            <div className="text-xs px-3 py-2 rounded-lg bg-error/10 text-error">{sourceError}</div>
          )}

          <div className="flex gap-2">
            <input
              type="url"
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder={t('addUrlPlaceholder')}
              className="input-field flex-1 px-3 py-1.5 text-sm"
            />
            <input
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder={t('addLabelPlaceholder')}
              className="input-field w-40 px-3 py-1.5 text-sm"
            />
            <button
              onClick={handleAddSource}
              disabled={!newUrl.trim() || addingSource}
              className="btn-primary px-3 py-1.5 text-xs disabled:opacity-30 disabled:cursor-not-allowed flex items-center gap-1"
            >
              <Plus size={12} />
              {t('add')}
            </button>
          </div>

          <div className="space-y-1">
            {sources.map((source) => (
              <div
                key={source.id}
                className="flex items-center gap-3 px-3 py-2 rounded-lg bg-card/40 border border-border-subtle group hover:bg-card transition-colors"
              >
                <input
                  type="checkbox"
                  checked={source.enabled}
                  onChange={(e) => toggleSource(source.id, e.target.checked)}
                  className="shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-foreground/75 truncate">{source.label || source.url}</p>
                  {source.label && <p className="text-xs text-muted/60 truncate">{source.url}</p>}
                </div>
                <button
                  onClick={() => removeSource(source.id)}
                  className="p-1 text-muted/60 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
            {!sourcesLoading && sources.length === 0 && (
              <p className="text-xs text-muted/60 text-center py-4">{t('noSources')}</p>
            )}
          </div>
        </div>

        {/* Preferences */}
        <div className="space-y-3 pt-3 border-t border-border-subtle">
          <p className="text-xs font-medium text-muted">{t('preferencesTitle')}</p>

          {prefsMsg && (
            <div className={`text-xs px-3 py-2 rounded-lg ${prefsMsg.type === 'success' ? 'bg-success/10 text-success' : 'bg-error/10 text-error'}`}>
              {prefsMsg.text}
            </div>
          )}

          <div className="space-y-2">
            <label className="text-xs text-muted">{t('locationLabel')}</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={t('locationPlaceholder')}
              className="input-field w-full px-3 py-1.5 text-sm"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs text-muted">{t('interestsLabel')}</label>
            <input
              type="text"
              value={interests}
              onChange={(e) => setInterests(e.target.value)}
              placeholder={t('interestsPlaceholder')}
              className="input-field w-full px-3 py-1.5 text-sm"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs text-muted">{t('agesLabel')}</label>
            <input
              type="text"
              value={ages}
              onChange={(e) => setAges(e.target.value)}
              placeholder={t('agesPlaceholder')}
              className="input-field w-full px-3 py-1.5 text-sm"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs text-muted">{t('notesLabel')}</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('notesPlaceholder')}
              rows={2}
              className="input-field w-full px-3 py-1.5 text-sm resize-none"
            />
          </div>

          <button
            onClick={handleSavePreferences}
            disabled={savingPrefs}
            className="btn-primary px-3 py-1.5 text-xs disabled:opacity-30 disabled:cursor-not-allowed flex items-center gap-1.5"
          >
            <Save size={12} />
            {savingPrefs ? t('saving') : t('save')}
          </button>
        </div>
      </div>
    </section>
  )
}
