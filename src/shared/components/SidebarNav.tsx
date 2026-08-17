'use client'
import { useCallback } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useLayoutStore } from '@/shared/stores/layout-store'
import { useAuth } from '@/hooks/useAuth'
import {
  LayoutGrid,
  Settings,
  Bot,
  LogOut,
  Sparkles,
  Search,
  CalendarDays,
  Brain,
  Wallet,
  Radar,
  Settings2,
  Workflow,
  LifeBuoy,
  ChevronRight,
  Compass,
  type LucideIcon,
} from 'lucide-react'
import { canAccessRoute } from '@/lib/permissions'
import { useModules } from '@/shared/hooks/useModules'
import type { ModuleId } from '@/lib/modules'
import { useIsMobile } from '@/shared/hooks/useMediaQuery'
import { useDrawStore } from '@/features/draw/stores/draw-store'
import { useSearchStore } from '@/features/search/components'
import { NotificationBell } from '@/features/notifications/components/NotificationBell'
import { signout } from '@/actions/auth'
import type { Profile } from '@/types/database'

interface NavLink {
  href: string
  labelKey: string
  icon: LucideIcon
  module?: ModuleId
}

// Nav regroup: the old flat list (split only by frequency, top vs. bottom)
// never told a new person which surfaces run the AI vs. which run the
// business. Chat stays pinned above every group on its own — it's the
// AI-first daily entry point (AGENTS.md: "the agent is the operator"), not
// just another Command item. Mission Control (mission-control epic, PRP 02)
// joins it here for the same reason: it's a "start your day here" surface,
// not something you navigate down to.
// labelKey resolves against the 'nav' message namespace (see src/messages/*.json).
const PINNED_LINKS: readonly NavLink[] = [
  { href: '/chat', labelKey: 'chat', icon: Bot },
  { href: '/mission-control', labelKey: 'missionControl', icon: Compass },
]

// Command: directing the AI workforce — what's automated, who's equipped to
// automate it, what it knows.
const COMMAND_LINKS: readonly NavLink[] = [
  { href: '/autonomia', labelKey: 'autonomy', icon: Workflow, module: 'autonomy' },
  { href: '/capabilities', labelKey: 'capabilities', icon: Settings2 },
  { href: '/segundo-cerebro', labelKey: 'brain', icon: Brain },
]

// Measure: the observatory. A group of one doesn't need a disclosure
// triangle, so Deck renders as a plain labeled row, not an accordion.
const MEASURE_LINK: NavLink = { href: '/deck', labelKey: 'deck', icon: Radar }

// Operate: the business itself, mirrored — daily-use surfaces the AI acts
// on for you.
const OPERATE_LINKS: readonly NavLink[] = [
  { href: '/board', labelKey: 'board', icon: LayoutGrid },
  { href: '/draw3', labelKey: 'canvas', icon: Sparkles },
  { href: '/finanzas', labelKey: 'finances', icon: Wallet, module: 'finances' },
]

/**
 * Bloque inferior fijo (PRP 25): configuración/consulta puntual, no trabajo
 * diario. Capabilities se movió a Command (nav regroup) — este bloque ya no
 * lo necesita. `canAccessRoute` sigue aplicando por fila — un `member` ve
 * solo Calendario y Ajustes. `module` (guided-tour epic PRP 01) hides an
 * entry when its module is off.
 */
const BOTTOM_LINKS: readonly NavLink[] = [
  { href: '/guide', labelKey: 'guide', icon: LifeBuoy, module: 'guide' },
  { href: '/calendar', labelKey: 'calendar', icon: CalendarDays },
  { href: '/settings', labelKey: 'settings', icon: Settings },
]

interface SidebarNavProps {
  members?: Profile[]
  loading?: boolean
  collapsed?: boolean
}

export function SidebarNav({ collapsed = false }: SidebarNavProps) {
  const pathname = usePathname()
  const t = useTranslations('nav')
  const { role, profile } = useAuth()
  const isMobile = useIsMobile()
  const closeLeftSidebar = useLayoutStore((s) => s.closeLeftSidebar)
  const lastPageId = useDrawStore((s) => s.lastPageId)
  // Hides surfaces this installation doesn't run (PRP 01). Optimistic-visible
  // while loading — the real gate is server-side, so this is cosmetic only.
  const { isEnabled: isModuleEnabled } = useModules()

  // En móvil el sidebar es un overlay: al elegir cualquier sección debe
  // cerrarse solo (antes quedaba abierto tapando la página elegida). En
  // desktop es persistente, no se toca.
  const handleNavigate = useCallback(() => {
    if (isMobile) closeLeftSidebar()
  }, [isMobile, closeLeftSidebar])

  const isVisible = useCallback(
    (link: NavLink) => canAccessRoute(link.href, role) && (!link.module || isModuleEnabled(link.module)),
    [role, isModuleEnabled]
  )

  const renderLink = (link: NavLink) => {
    const rawHref = link.href
    const href = rawHref === '/draw3' && lastPageId ? `${rawHref}/${lastPageId}` : rawHref
    const isActive = pathname === rawHref || pathname.startsWith(`${rawHref}/`)
    const label = t(link.labelKey)
    const className = `${collapsed ? 'nav-item h-10 w-10 justify-center p-0' : 'nav-item text-sm md:text-xs'} ${isActive ? 'nav-item-active' : ''}`
    const Icon = link.icon

    return (
      <Link key={rawHref} href={href} onClick={handleNavigate} className={className} title={label} aria-label={label}>
        <Icon className="size-6 md:size-[15px]" />
        {!collapsed && label}
      </Link>
    )
  }

  const pinnedLinks = PINNED_LINKS.filter(isVisible)
  const commandLinks = COMMAND_LINKS.filter(isVisible)
  const measureVisible = isVisible(MEASURE_LINK)
  const operateLinks = OPERATE_LINKS.filter(isVisible)
  const bottomLinks = BOTTOM_LINKS.filter(isVisible)
  const hasGroupedContent = commandLinks.length > 0 || measureVisible || operateLinks.length > 0

  return (
    <div className={`flex h-full min-h-0 flex-col overflow-hidden ${collapsed ? 'items-center' : ''}`}>
      {/* Scrollable content */}
      <div className={`flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain ${collapsed ? 'w-full items-center' : ''}`}>

      {/* Brand lockup: Bot + wordmark (solo icono cuando esta colapsado) */}
      <div className={collapsed ? 'flex flex-col items-center px-2 pt-4 pb-1' : 'flex items-center gap-2 px-4 pt-4 pb-1'}>
        <Bot className="size-6 shrink-0 text-primary" aria-hidden="true" />
        {!collapsed && (
          <span className="font-sans text-[12px] font-semibold tracking-[0.14em] uppercase text-foreground truncate">
            business-os-new
          </span>
        )}
      </div>

      {/* Top row: Search (Miro-style, replaces removed header) */}
      <div className={collapsed ? 'flex flex-col items-center gap-2 px-2 pt-2 pb-2' : 'flex items-center gap-1 px-3 pt-2 pb-2'}>
        <button
          onClick={() => useSearchStore.getState().toggle()}
          className={collapsed ? 'icon-btn size-10' : 'nav-item flex-1 text-sm md:text-xs'}
          title={t('searchShortcut')}
          aria-label={t('search')}
        >
          <Search className="size-5 md:size-[15px]" />
          {!collapsed && (
            <>
              <span className="flex-1 text-left">{t('search')}</span>
              <kbd className="hidden md:inline text-[9px] px-1 py-0.5 rounded bg-card-hover text-muted border border-border-subtle">⌘K</kbd>
            </>
          )}
        </button>
      </div>

      <div className={collapsed ? 'mx-3 w-10 border-t border-border-subtle' : 'mx-3 border-t border-border-subtle'} />

      {/* Navigation: Chat + Mission Control pinned above three labeled
          clusters — Command (direct the AI), Measure (watch it), Operate
          (the business itself). */}
      <div className={collapsed ? 'flex w-full flex-col items-center gap-1 px-2 pt-2 pb-2' : 'px-3 pt-2 pb-2 space-y-1'}>
        {pinnedLinks.map(renderLink)}

        {hasGroupedContent && (
          <div className={collapsed ? 'my-1 w-8 border-t border-border-subtle' : 'mx-1 my-1.5 border-t border-border-subtle'} />
        )}

        {collapsed ? (
          <>
            {commandLinks.map(renderLink)}
            {measureVisible && renderLink(MEASURE_LINK)}
            {operateLinks.map(renderLink)}
          </>
        ) : (
          <>
            {commandLinks.length > 0 && (
              <details open className="group">
                <summary className="flex cursor-pointer select-none items-center gap-1.5 rounded-md px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted [&::-webkit-details-marker]:hidden [&::marker]:hidden">
                  {t('groupCommand')}
                  <ChevronRight className="ml-auto size-3 shrink-0 transition-transform group-open:rotate-90" />
                </summary>
                <div className="flex flex-col gap-0.5 pb-1 pt-0.5">{commandLinks.map(renderLink)}</div>
              </details>
            )}

            {measureVisible && (
              <div>
                <div className="px-2.5 pt-1 pb-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
                  {t('groupMeasure')}
                </div>
                {renderLink(MEASURE_LINK)}
              </div>
            )}

            {operateLinks.length > 0 && (
              <details open className="group">
                <summary className="flex cursor-pointer select-none items-center gap-1.5 rounded-md px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted [&::-webkit-details-marker]:hidden [&::marker]:hidden">
                  {t('groupOperate')}
                  <ChevronRight className="ml-auto size-3 shrink-0 transition-transform group-open:rotate-90" />
                </summary>
                <div className="flex flex-col gap-0.5 pb-1 pt-0.5">{operateLinks.map(renderLink)}</div>
              </details>
            )}
          </>
        )}
      </div>

      </div>{/* end scrollable content */}

      {/* Bottom section — Guide/Calendar/Settings (PRP 25 + nav regroup), Notifications, Sign Out */}
      <div
        className={`${collapsed ? 'flex w-full shrink-0 flex-col items-center gap-2 overflow-y-auto overscroll-contain px-2' : 'shrink-0 overflow-y-auto overscroll-contain px-3'} max-h-[min(46vh,22rem)] border-t border-border-subtle bg-surface/95`}
        style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
      >
        {/* Configuración/consulta puntual, no trabajo diario — de ahí que vivan
            aparte de la navegación agrupada de arriba. */}
        <div className={collapsed ? 'flex w-full flex-col items-center gap-1 py-1' : 'py-1.5 space-y-1'}>
          {bottomLinks.map(renderLink)}
        </div>

        {/* Fila de iconos (2 jul 2026): notificaciones + sign out. Settings
            subió a fila etiquetada arriba (PRP 25) — ya no vive aquí también. */}
        <div className={collapsed ? 'flex flex-col items-center gap-1 py-1' : 'flex items-center justify-around px-2 py-1.5'}>
          {/* En móvil el bell vive en el Header global; montarlo TAMBIÉN aquí
              (el aside sigue en el DOM aunque esté fuera de pantalla) duplicaba
              fetch + canal realtime de notificaciones en cada carga. */}
          {!isMobile && <NotificationBell compact placement="top" ghost />}
          <form action={signout}>
            <button
              type="submit"
              className="icon-btn-ghost size-9 hover:text-error"
              title={t('signOut')}
              aria-label={t('signOut')}
            >
              <LogOut className="size-5 md:size-[16px]" />
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
