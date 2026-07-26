'use client'
import { useState, useEffect, useCallback, useRef, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { useTranslations, useLocale } from 'next-intl'
import { createClient } from '@/lib/supabase/client'
import type { Locale } from '@/i18n/config'
import { LOCALE_TAG } from '@/i18n/config'
import { useAuth } from '@/hooks/useAuth'
import { updateProfile, updateAvatar } from '@/actions/auth'
import {
  Tag,
  Plus,
  Trash2,
  XCircle,
  Save,
  Palette,
  AlertTriangle,
  Bell,
  BellOff,
  Smartphone,
  Camera,
  Mail,
  Shield,
  CalendarDays,
  Loader2,
  UserCircle,
  Keyboard,
  Languages,
  LayoutGrid,
  Plug,
  Bot,
} from 'lucide-react'
import type { Label } from '@/types/database'
import { usePushSubscription } from '@/features/notifications/hooks/usePushSubscription'
import { useGoogleCalendarConnections } from '@/features/calendar/hooks/useGoogleCalendarConnections'
import { LocalEventsCard } from '@/features/local-events/components/LocalEventsCard'
import { AgentsTab } from '@/features/agents-admin/components/AgentsTab'
import { ModulesSection } from '@/features/modules-admin/components/ModulesSection'
import { useToast } from '@/shared/components/toast'
import { ThemeToggle } from '@/shared/components/ThemeToggle'
import { LanguageSwitcher } from '@/shared/components/LanguageSwitcher'
import { CANVAS_SHORTCUTS, shortcutsByCategory } from '@/features/draw3/shortcuts/registry'

type SettingsTab = 'general' | 'workspace' | 'integrations' | 'agents'
const SETTINGS_TABS: SettingsTab[] = ['general', 'workspace', 'integrations', 'agents']

function SettingsTabButton({
  active, onClick, icon: Icon, label,
}: { active: boolean; onClick: () => void; icon: typeof UserCircle; label: string }) {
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

const PRESET_COLORS = [
  '#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4',
  '#3b82f6', '#8b5cf6', '#ec4899', '#6b7280', '#14b8a6',
]

function SettingsContent() {
  const t = useTranslations('settings')
  const tCommon = useTranslations('common')
  const locale = useLocale() as Locale
  const { isOwner, profile, role } = useAuth()
  const toast = useToast()
  const searchParams = useSearchParams()
  const viewParam = searchParams.get('view') as SettingsTab | null
  const initialTab: SettingsTab = viewParam && SETTINGS_TABS.includes(viewParam) ? viewParam : 'general'
  const [tab, setTab] = useState<SettingsTab>(initialTab)
  const labelsRef = useRef<HTMLElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const { status: pushStatus, loading: pushLoading, subscribe, unsubscribe } = usePushSubscription()
  const isAdminOrOwner = role === 'owner' || role === 'admin'
  const { loading: gcalLoading, personal: gcalPersonal, business: gcalBusiness, connect: gcalConnect, disconnect: gcalDisconnect } = useGoogleCalendarConnections()
  const [labels, setLabels] = useState<Label[]>([])
  const [newLabelName, setNewLabelName] = useState('')
  const [newLabelColor, setNewLabelColor] = useState(PRESET_COLORS[0])

  // Profile state
  const [profileName, setProfileName] = useState('')
  const [profileNameLoaded, setProfileNameLoaded] = useState(false)
  const [profileSaving, setProfileSaving] = useState(false)
  const [avatarUploading, setAvatarUploading] = useState(false)
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)
  const [profileMsg, setProfileMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  if (profile && !profileNameLoaded) {
    setProfileName(profile.full_name ?? '')
    setProfileNameLoaded(true)
  }

  const avatarSrc = avatarPreview ?? profile?.avatar_url
  const initials = (profile?.full_name ?? profile?.email ?? '?')
    .split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setAvatarPreview(URL.createObjectURL(file))
    setAvatarUploading(true)
    setProfileMsg(null)
    const fd = new FormData()
    fd.append('avatar', file)
    const result = await updateAvatar(fd)
    setAvatarUploading(false)
    if (result.error) {
      setProfileMsg({ type: 'error', text: result.error })
      setAvatarPreview(null)
    } else {
      toast.success(t('profile.avatarUpdated'))
      if (result.avatar_url) setAvatarPreview(result.avatar_url)
    }
  }

  const handleSaveProfileName = async () => {
    setProfileSaving(true)
    setProfileMsg(null)
    const fd = new FormData()
    fd.append('full_name', profileName)
    const result = await updateProfile(fd)
    setProfileSaving(false)
    if (result.error) {
      setProfileMsg({ type: 'error', text: result.error })
    } else {
      toast.success(t('profile.nameUpdated'))
    }
  }
  const [editingLabel, setEditingLabel] = useState<string | null>(null)
  const [editLabelName, setEditLabelName] = useState('')
  const [editLabelColor, setEditLabelColor] = useState('')
  const [isMobilePwa, setIsMobilePwa] = useState(false)
  const [saving, setSaving] = useState(false)

  const fetchData = useCallback(async () => {
    const supabase = createClient()
    const labelsRes = await supabase.from('labels').select('*').order('name')
    if (labelsRes.data) setLabels(labelsRes.data as Label[])
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  useEffect(() => {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches
      || (navigator as unknown as { standalone?: boolean }).standalone === true
    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)
    setIsMobilePwa(isStandalone && isMobile)
  }, [])

  useEffect(() => {
    const section = searchParams.get('section')
    if (section === 'labels') setTab('workspace')
  }, [searchParams])

  // Separate from the tab switch above: labelsRef only mounts once the
  // workspace tab's content actually renders, so this waits for `tab` itself
  // to flip before scrolling.
  useEffect(() => {
    if (tab === 'workspace' && searchParams.get('section') === 'labels') {
      labelsRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [tab, searchParams])

  useEffect(() => {
    const connected = searchParams.get('calendarConnected')
    const error = searchParams.get('calendarError')
    if (connected) {
      setTab('integrations')
      toast.success(t('googleCalendar.connectedToast'))
    } else if (error) {
      setTab('integrations')
      const key = error === 'forbidden' ? 'errorForbidden'
        : error === 'access_denied' ? 'errorAccessDenied'
        : error === 'state_mismatch' ? 'errorStateMismatch'
        : 'errorGeneric'
      toast.error(t(`googleCalendar.${key}`))
    }
  }, [searchParams, t, toast])

  const handleCreateLabel = async () => {
    if (!newLabelName.trim()) return
    setSaving(true)
    const supabase = createClient()
    const { data } = await supabase
      .from('labels')
      .insert({ name: newLabelName.trim(), color: newLabelColor })
      .select('*')
      .single()
    if (data) {
      setLabels((prev) => [...prev, data as Label])
      toast.success(tCommon('toast.saved'))
    } else {
      toast.error(tCommon('toast.saveFailed'))
    }
    setNewLabelName('')
    setNewLabelColor(PRESET_COLORS[Math.floor(Math.random() * PRESET_COLORS.length)])
    setSaving(false)
  }

  const handleUpdateLabel = async (id: string) => {
    if (!editLabelName.trim()) return
    setSaving(true)
    const supabase = createClient()
    const { error } = await supabase
      .from('labels')
      .update({ name: editLabelName.trim(), color: editLabelColor })
      .eq('id', id)
    if (error) {
      toast.error(tCommon('toast.saveFailed'))
    } else {
      setLabels((prev) =>
        prev.map((l) => l.id === id ? { ...l, name: editLabelName.trim(), color: editLabelColor } : l)
      )
      toast.success(tCommon('toast.saved'))
    }
    setEditingLabel(null)
    setSaving(false)
  }

  const handleDeleteLabel = async (id: string) => {
    const supabase = createClient()
    const { error } = await supabase.from('labels').delete().eq('id', id)
    if (error) {
      toast.error(tCommon('toast.saveFailed'))
      return
    }
    setLabels((prev) => prev.filter((l) => l.id !== id))
    toast.success(tCommon('toast.saved'))
  }

  const startEditLabel = (label: Label) => {
    setEditingLabel(label.id)
    setEditLabelName(label.name)
    setEditLabelColor(label.color)
  }

  return (
    <div className="h-full overflow-y-auto">
    <div className="max-w-3xl mx-auto p-6 space-y-8 pb-24">
      <div className="flex items-center gap-4">
        <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-primary/12 border border-primary/30 shadow-glow-purple">
          <UserCircle size={20} className="text-primary" strokeWidth={1.8} />
        </span>
        <div>
          <h1 className="font-sans text-3xl md:text-4xl font-bold tracking-tight leading-none bg-gradient-to-r from-foreground to-primary bg-clip-text text-transparent">
            {t('title')}
          </h1>
          <p className="text-[11px] text-muted mt-1 italic font-sans">{t('subtitle')}</p>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <SettingsTabButton active={tab === 'general'} onClick={() => setTab('general')} icon={UserCircle} label={t('tabs.general')} />
        <SettingsTabButton active={tab === 'workspace'} onClick={() => setTab('workspace')} icon={LayoutGrid} label={t('tabs.workspace')} />
        {isAdminOrOwner && (
          <SettingsTabButton active={tab === 'integrations'} onClick={() => setTab('integrations')} icon={Plug} label={t('tabs.integrations')} />
        )}
        {isAdminOrOwner && (
          <SettingsTabButton active={tab === 'agents'} onClick={() => setTab('agents')} icon={Bot} label={t('tabs.agents')} />
        )}
      </div>

      {tab === 'general' && (
      <>
      <section className="solid-card overflow-hidden p-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Palette size={16} className="text-muted" />
              <h2 className="text-sm font-semibold text-foreground/85">{t('theme.title')}</h2>
            </div>
            <p className="text-xs text-muted/80 mt-1">{t('theme.subtitle')}</p>
          </div>
          <div className="w-36">
            <ThemeToggle />
          </div>
        </div>
      </section>

      <section className="solid-card overflow-hidden p-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Languages size={16} className="text-muted" />
              <h2 className="text-sm font-semibold text-foreground/85">{t('language.title')}</h2>
            </div>
            <p className="text-xs text-muted/80 mt-1">{t('language.subtitle')}</p>
          </div>
          <LanguageSwitcher />
        </div>
      </section>

      {/* Profile */}
      <section className="solid-card overflow-hidden">
        <div className="px-5 py-4 border-b border-border-subtle">
          <div className="flex items-center gap-2">
            <UserCircle size={16} className="text-muted" />
            <h2 className="text-sm font-semibold text-foreground/85">{t('profile.title')}</h2>
          </div>
          <p className="text-xs text-muted/80 mt-1">{t('profile.subtitle')}</p>
        </div>
        <div className="p-5 space-y-5">
          {profileMsg && (
            <div className={`text-xs px-3 py-2 rounded-lg ${profileMsg.type === 'success' ? 'bg-success/10 text-success' : 'bg-error/10 text-error'}`}>
              {profileMsg.text}
            </div>
          )}

          {/* Avatar + Name row */}
          <div className="flex items-start gap-5">
            <button
              onClick={() => fileRef.current?.click()}
              className="relative group flex-shrink-0"
              disabled={avatarUploading}
            >
              {avatarSrc ? (
                <img src={avatarSrc} alt={t('profile.avatarAlt')} className="w-20 h-20 rounded-full object-cover border-2 border-border" />
              ) : (
                <div className="w-20 h-20 rounded-full bg-primary flex items-center justify-center text-white text-xl font-bold border-2 border-border">
                  {initials}
                </div>
              )}
              <div className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                {avatarUploading ? <Loader2 size={18} className="animate-spin text-foreground/75" /> : <Camera size={18} className="text-foreground/75" />}
              </div>
            </button>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleAvatarChange} className="hidden" />

            <div className="flex-1 space-y-2">
              <label className="text-xs font-medium text-muted">{t('profile.displayName')}</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={profileName}
                  onChange={e => setProfileName(e.target.value)}
                  placeholder={t('profile.namePlaceholder')}
                  className="input-field flex-1 px-3 py-1.5 text-sm"
                />
                <button
                  onClick={handleSaveProfileName}
                  disabled={profileSaving || profileName === (profile?.full_name ?? '')}
                  className="btn-primary px-3 py-1.5 text-xs disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  {profileSaving ? t('profile.saving') : t('profile.save')}
                </button>
              </div>
            </div>
          </div>

          {/* Account info */}
          <div className="flex flex-wrap gap-x-8 gap-y-3 pt-2 border-t border-border-subtle">
            <div className="flex items-center gap-2">
              <Mail size={14} className="text-muted/80" />
              <span className="text-xs text-muted">{profile?.email ?? '—'}</span>
            </div>
            <div className="flex items-center gap-2">
              <Shield size={14} className="text-muted/80" />
              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                profile?.role === 'owner' ? 'bg-primary/20 text-primary' : 'bg-blue-500/20 text-blue-400'
              }`}>
                {profile?.role === 'owner' ? t('profile.roleOwner') : t('profile.roleMember')}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <CalendarDays size={14} className="text-muted/80" />
              <span className="text-xs text-muted">
                {t('profile.since', {
                  date: profile?.created_at
                    ? new Date(profile.created_at).toLocaleDateString(LOCALE_TAG[locale], { month: 'short', year: 'numeric' })
                    : '—',
                })}
              </span>
            </div>
          </div>
        </div>
      </section>
      </>
      )}

      {/* Labels Management — Owner only */}
      {/* Módulos: qué superficies corre esta instalación (PRP 01). Vive dentro
          del tab workspace — ya es owner-only y ya significa "qué ES esta
          instalación" — en vez de como quinto tab propio. */}
      {tab === 'workspace' && isOwner && <ModulesSection />}

      {tab === 'workspace' && isOwner && (
      <section ref={labelsRef} className="bg-card border border-border rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-border-subtle">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Tag size={16} className="text-muted" />
              <h2 className="text-sm font-semibold text-foreground/85">{t('labels.title')}</h2>
              <span className="text-[10px] bg-card-hover px-1.5 py-0.5 rounded-full text-muted/80">
                {labels.length}
              </span>
            </div>
          </div>
          <p className="text-xs text-muted/80 mt-1">{t('labels.subtitle')}</p>
        </div>
        <div className="p-5 space-y-3">
          {/* Create new label */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5">
              {PRESET_COLORS.map((color) => (
                <button
                  key={color}
                  onClick={() => setNewLabelColor(color)}
                  className={`w-5 h-5 rounded-full transition-transform ${
                    newLabelColor === color ? 'ring-2 ring-white/30 ring-offset-1 ring-offset-[#0a0a0f] scale-110' : 'hover:scale-110'
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
            <input
              type="text"
              value={newLabelName}
              onChange={(e) => setNewLabelName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleCreateLabel() }}
              placeholder={t('labels.newLabelPlaceholder')}
              className="flex-1 bg-card-hover border border-border rounded-lg px-3 py-1.5 text-sm text-foreground/85 placeholder:text-muted/60 outline-none focus:border-border-accent"
            />
            <button
              onClick={handleCreateLabel}
              disabled={!newLabelName.trim() || saving}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-card-active text-foreground/70 border border-border hover:bg-card-active transition-colors disabled:opacity-30"
            >
              <Plus size={12} />
              {t('labels.add')}
            </button>
          </div>

          {/* Existing labels */}
          <div className="space-y-1">
            {labels.map((label) => (
              <div
                key={label.id}
                className="flex items-center gap-3 px-3 py-2 rounded-lg bg-card/40 border border-border-subtle group hover:bg-card transition-colors"
              >
                {editingLabel === label.id ? (
                  <>
                    <div className="flex items-center gap-1">
                      {PRESET_COLORS.map((color) => (
                        <button
                          key={color}
                          onClick={() => setEditLabelColor(color)}
                          className={`w-4 h-4 rounded-full transition-transform ${
                            editLabelColor === color ? 'ring-2 ring-white/30 scale-110' : ''
                          }`}
                          style={{ backgroundColor: color }}
                        />
                      ))}
                    </div>
                    <input
                      type="text"
                      value={editLabelName}
                      onChange={(e) => setEditLabelName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleUpdateLabel(label.id)
                        if (e.key === 'Escape') setEditingLabel(null)
                      }}
                      autoFocus
                      className="flex-1 bg-card-hover border border-border rounded px-2 py-0.5 text-sm text-foreground outline-none"
                    />
                    <button
                      onClick={() => handleUpdateLabel(label.id)}
                      className="p-1 text-emerald-400 hover:text-emerald-300 transition-colors"
                    >
                      <Save size={14} />
                    </button>
                    <button
                      onClick={() => setEditingLabel(null)}
                      className="p-1 text-muted/80 hover:text-foreground/70 transition-colors"
                    >
                      <XCircle size={14} />
                    </button>
                  </>
                ) : (
                  <>
                    <span
                      className="w-3.5 h-3.5 rounded-full flex-shrink-0"
                      style={{ backgroundColor: label.color }}
                    />
                    <span className="flex-1 text-sm text-foreground/75">{label.name}</span>
                    <button
                      onClick={() => startEditLabel(label)}
                      className="p-1 text-muted/60 hover:text-muted opacity-0 group-hover:opacity-100 transition-all"
                    >
                      <Palette size={12} />
                    </button>
                    <button
                      onClick={() => handleDeleteLabel(label.id)}
                      className="p-1 text-muted/60 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all"
                    >
                      <Trash2 size={12} />
                    </button>
                  </>
                )}
              </div>
            ))}
            {labels.length === 0 && (
              <p className="text-xs text-muted/60 text-center py-4">{t('labels.noneYet')}</p>
            )}
          </div>
        </div>
      </section>
      )}

      {/* Push Notifications — mobile PWA only */}
      {tab === 'general' && isMobilePwa && (
      <section className="solid-card overflow-hidden">
        <div className="px-5 py-4 border-b border-border-subtle">
          <div className="flex items-center gap-2">
            <Smartphone size={16} className="text-muted" />
            <h2 className="text-sm font-semibold text-foreground/85">{t('push.title')}</h2>
          </div>
          <p className="text-xs text-muted/80 mt-1">{t('push.subtitle')}</p>
        </div>
        <div className="p-5">
          {pushStatus === 'unsupported' && (
            <div className="flex items-center gap-2 text-xs text-muted/80">
              <BellOff size={14} />
              <span>{t('push.unsupported')}</span>
            </div>
          )}

          {pushStatus === 'denied' && (
            <div className="flex items-center gap-2 text-xs text-yellow-400/70">
              <AlertTriangle size={14} />
              <span>{t('push.denied')}</span>
            </div>
          )}

          {(pushStatus === 'subscribed' || pushStatus === 'unsubscribed') && (
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                  pushStatus === 'subscribed' ? 'bg-violet-500/20 text-violet-400' : 'bg-card-hover text-muted/80'
                }`}>
                  {pushStatus === 'subscribed' ? <Bell size={16} /> : <BellOff size={16} />}
                </div>
                <div>
                  <p className="text-sm text-foreground/75">
                    {pushStatus === 'subscribed' ? t('push.active') : t('push.off')}
                  </p>
                  <p className="text-xs text-muted/80 mt-0.5">
                    {pushStatus === 'subscribed'
                      ? t('push.activeBody')
                      : t('push.offBody')}
                  </p>
                </div>
              </div>
              <button
                onClick={pushStatus === 'subscribed' ? unsubscribe : subscribe}
                disabled={pushLoading}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-40
                  ${pushStatus === 'subscribed'
                    ? 'bg-card-hover text-muted border border-border hover:bg-red-400/[0.08] hover:text-red-400/70 hover:border-red-400/20'
                    : 'bg-violet-500/90 hover:bg-violet-500 text-foreground'
                  }`}
              >
                {pushLoading ? (
                  <span className="w-3 h-3 border border-current/30 border-t-current rounded-full animate-spin" />
                ) : pushStatus === 'subscribed' ? (
                  <BellOff size={12} />
                ) : (
                  <Bell size={12} />
                )}
                {pushStatus === 'subscribed' ? t('push.disable') : t('push.enable')}
              </button>
            </div>
          )}

          {pushStatus === 'loading' && (
            <div className="flex items-center gap-2 text-xs text-muted/80">
              <span className="w-3 h-3 border border-border-accent border-t-white/50 rounded-full animate-spin" />
              <span>{t('push.checking')}</span>
            </div>
          )}
        </div>
      </section>
      )}

      {/* Google Calendar — owner/admin, conecta las cuentas del hogar via OAuth */}
      {tab === 'integrations' && isAdminOrOwner && (
      <section className="solid-card overflow-hidden">
        <div className="px-5 py-4 border-b border-border-subtle">
          <div className="flex items-center gap-2">
            <CalendarDays size={16} className="text-muted" />
            <h2 className="text-sm font-semibold text-foreground/85">{t('googleCalendar.title')}</h2>
          </div>
          <p className="text-xs text-muted/80 mt-1">{t('googleCalendar.subtitle')}</p>
        </div>
        <div className="p-5 space-y-3">
          {gcalLoading ? (
            <div className="flex items-center gap-2 text-xs text-muted/80">
              <span className="w-3 h-3 border border-border-accent border-t-white/50 rounded-full animate-spin" />
              <span>{t('googleCalendar.checking')}</span>
            </div>
          ) : (
            <>
              {([['personal', gcalPersonal, t('googleCalendar.personalLabel')], ['business', gcalBusiness, t('googleCalendar.businessLabel')]] as const).map(
                ([type, connection, label]) => (
                  <div key={type} className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-foreground/75">{label}</p>
                      <p className="text-xs text-muted/80 mt-0.5">{connection?.email ?? t('googleCalendar.notConnected')}</p>
                    </div>
                    <button
                      onClick={async () => {
                        if (!connection) {
                          gcalConnect(type)
                          return
                        }
                        const ok = await gcalDisconnect(type)
                        if (ok) toast.success(t('googleCalendar.disconnectedToast'))
                        else toast.error(t('googleCalendar.errorGeneric'))
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors
                        ${connection
                          ? 'bg-card-hover text-muted border border-border hover:bg-red-400/[0.08] hover:text-red-400/70 hover:border-red-400/20'
                          : 'bg-violet-500/90 hover:bg-violet-500 text-foreground'
                        }`}
                    >
                      {connection ? t('googleCalendar.disconnect') : t('googleCalendar.connect')}
                    </button>
                  </div>
                )
              )}
            </>
          )}
        </div>
      </section>
      )}

      {/* Local Events — owner/admin, config for PRP 09's daily events-scout cron */}
      {tab === 'integrations' && isAdminOrOwner && <LocalEventsCard />}

      {/* Ops (movido del sidebar, 2 jul 2026) — antes ungated; ahora owner/admin
          como el resto de esta pestaña, ya que /ops mismo ya lo es
          (src/lib/permissions.ts) y mostrarlo a un member era un enlace muerto. */}
      {tab === 'integrations' && isAdminOrOwner && (
      <section className="solid-card overflow-hidden">
        <div className="px-5 py-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-foreground/85">{t('ops.title')}</h2>
            <p className="text-xs text-muted mt-0.5">{t('ops.subtitle')}</p>
          </div>
          <a href="/ops" className="nav-item text-xs border border-border-subtle px-3 py-1.5">{t('ops.openOps')}</a>
        </div>
      </section>
      )}

      {/* Agents — owner/admin (PRP 10) */}
      {tab === 'agents' && isAdminOrOwner && <AgentsTab />}

      {/* Canvas Shortcuts */}
      {tab === 'workspace' && (
      <section className="solid-card overflow-hidden">
        <div className="px-5 py-4 border-b border-border-subtle">
          <div className="flex items-center gap-2">
            <Keyboard size={16} className="text-muted" />
            <h2 className="text-sm font-semibold text-foreground/85">{t('canvasShortcuts.title')}</h2>
            <span className="text-[10px] bg-card-hover px-1.5 py-0.5 rounded-full text-muted/80">
              {CANVAS_SHORTCUTS.length}
            </span>
          </div>
          <p className="text-xs text-muted/80 mt-1">{t('canvasShortcuts.subtitle')}</p>
        </div>
        <div className="p-5 space-y-4">
          {Object.entries(shortcutsByCategory()).map(([category, entries]) => (
            <div key={category}>
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-muted/80">
                {t(`canvasShortcuts.categories.${category}`)}
              </div>
              <div className="space-y-1">
                {entries.map((entry) => (
                  <div
                    key={`${entry.category}-${entry.keys}-${entry.action}`}
                    className="flex items-center justify-between rounded-lg bg-card/40 border border-border-subtle px-3 py-1.5"
                  >
                    <span className="text-xs text-foreground/75">{t(`canvasShortcuts.actions.${entry.action}`)}</span>
                    <kbd className="text-[10px] font-mono px-2 py-0.5 rounded border border-border bg-card-hover text-foreground/85">
                      {entry.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
      )}

    </div>
    </div>
  )
}

export default function SettingsPage() {
  return (
    <Suspense>
      <SettingsContent />
    </Suspense>
  )
}
