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

const NAV_LINKS = [
  // Nucleo del producto: el chat con tu agente primero (AI-first), luego las
  // superficies-espejo (board, canvas). Calendario, Capabilities y Ajustes
  // viven en el bloque inferior (PRP 25) — no son superficies de trabajo
  // diario, son "a donde vas a configurar/consultar algo puntual". Ops se
  // pliega dentro de /deck en el mismo PRP, así que ya no tiene entrada aquí.
  // labelKey resolves against the 'nav' message namespace (see src/messages/*.json).
  // `module` (optional) gates the entry on installation_modules — a surface
  // this installation doesn't run is hidden entirely (PRP 01). Entries with no
  // `module` are always present.
  { href: '/chat', labelKey: 'chat', icon: Bot },
  { href: '/deck', labelKey: 'deck', icon: Radar },
  { href: '/board', labelKey: 'board', icon: LayoutGrid },
  { href: '/draw3', labelKey: 'canvas', icon: Sparkles },
  { href: '/segundo-cerebro', labelKey: 'brain', icon: Brain },
  { href: '/finanzas', labelKey: 'finances', icon: Wallet, module: 'finances' },
  // Autonomy-map epic (PRP 01): off by default (installation_modules), so
  // this entry is invisible on every installation until an owner opts in.
  { href: '/autonomia', labelKey: 'autonomy', icon: Workflow, module: 'autonomy' },
] as const satisfies readonly { href: string; labelKey: string; icon: unknown; module?: ModuleId }[]

/**
 * Bloque inferior fijo (PRP 25): configuración/consulta puntual, no trabajo
 * diario. `canAccessRoute` sigue aplicando por fila — un `member` ve solo
 * Calendario y Ajustes, sin un hueco donde iría Capabilities. `module`
 * (guided-tour epic PRP 01) hides an entry when its module is off, same
 * filter NAV_LINKS already applies — this block had no such key before.
 */
const BOTTOM_LINKS = [
  { href: '/guide', labelKey: 'guide', icon: LifeBuoy, module: 'guide' },
  { href: '/capabilities', labelKey: 'capabilities', icon: Settings2 },
  { href: '/calendar', labelKey: 'calendar', icon: CalendarDays },
  { href: '/settings', labelKey: 'settings', icon: Settings },
] as const satisfies readonly { href: string; labelKey: string; icon: unknown; module?: ModuleId }[]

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

      {/* Navigation Links (grouped by section) */}
      <div className={collapsed ? 'flex w-full flex-col items-center gap-1 px-2 pt-2 pb-2' : 'px-3 pt-2 pb-2 space-y-2'}>
        {NAV_LINKS
          .filter(({ href }) => canAccessRoute(href, role))
          .filter((link) => !('module' in link) || isModuleEnabled(link.module))
          .map(({ href: rawHref, labelKey, icon: Icon }) => {
          const href =
            rawHref === '/draw3' && lastPageId ? `${rawHref}/${lastPageId}` : rawHref
          const isActive = pathname === rawHref || pathname.startsWith(`${rawHref}/`)
          const label = t(labelKey)
          const className = `${collapsed ? 'nav-item h-10 w-10 justify-center p-0' : 'nav-item text-sm md:text-xs'} ${isActive ? 'nav-item-active' : ''}`

          // Literal data-tour anchor for the __smoke tour (guided-tour epic
          // PRP 02) — anchors.test.ts scans src/ for the plain string
          // `data-tour="sidebar.chat"`; a composed/interpolated value would
          // silently stop being verified, so this stays its own branch
          // rather than a dynamic attribute on the shared <Link> below.
          if (rawHref === '/chat') {
            return (
              <Link
                key={rawHref}
                href={href}
                onClick={handleNavigate}
                data-tour="sidebar.chat"
                className={className}
                title={label}
                aria-label={label}
              >
                <Icon className="size-6 md:size-[15px]" />
                {!collapsed && label}
              </Link>
            )
          }

          return (
            <Link
              key={rawHref}
              href={href}
              onClick={handleNavigate}
              className={className}
              title={label}
              aria-label={label}
            >
              <Icon className="size-6 md:size-[15px]" />
              {!collapsed && label}
            </Link>
          )
        })}
      </div>

      </div>{/* end scrollable content */}

      {/* Bottom section — Capabilities/Calendar/Settings (PRP 25), Notifications, Sign Out */}
      <div
        className={`${collapsed ? 'flex w-full shrink-0 flex-col items-center gap-2 overflow-y-auto overscroll-contain px-2' : 'shrink-0 overflow-y-auto overscroll-contain px-3'} max-h-[min(46vh,22rem)] border-t border-border-subtle bg-surface/95`}
        style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
      >
        {/* Configuración/consulta puntual, no trabajo diario — de ahí que vivan
            aparte de NAV_LINKS. Mismas filas etiquetadas que arriba, no iconos
            sueltos: Capabilities y Calendario ganaron el mismo tratamiento que
            Ajustes ya tenía antes de este PRP. */}
        <div className={collapsed ? 'flex w-full flex-col items-center gap-1 py-1' : 'py-1.5 space-y-1'}>
          {BOTTOM_LINKS
            .filter(({ href }) => canAccessRoute(href, role))
            .filter((link) => !('module' in link) || isModuleEnabled(link.module))
            .map(({ href, labelKey, icon: Icon }) => {
              const isActive = pathname === href || pathname.startsWith(`${href}/`)
              const label = t(labelKey)
              const className = `${collapsed ? 'nav-item h-10 w-10 justify-center p-0' : 'nav-item text-sm md:text-xs'} ${isActive ? 'nav-item-active' : ''}`

              // Same literal-anchor reasoning as the /chat branch above.
              if (href === '/guide') {
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={handleNavigate}
                    data-tour="sidebar.guide"
                    className={className}
                    title={label}
                    aria-label={label}
                  >
                    <Icon className="size-6 md:size-[15px]" />
                    {!collapsed && label}
                  </Link>
                )
              }

              return (
                <Link
                  key={href}
                  href={href}
                  onClick={handleNavigate}
                  className={className}
                  title={label}
                  aria-label={label}
                >
                  <Icon className="size-6 md:size-[15px]" />
                  {!collapsed && label}
                </Link>
              )
            })}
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
