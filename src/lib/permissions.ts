import type { UserRole } from '@/types/database'

const ROUTE_PERMISSIONS: Record<string, UserRole[]> = {
  '/': ['owner', 'admin', 'member'],
  '/board': ['owner', 'admin', 'member'],
  '/chat': ['owner', 'admin', 'member'],
  '/activity': ['owner'],
  // '/cron' redirects to '/ops?view=cron' (src/app/(main)/cron/page.tsx) — the
  // real gate lives on '/ops' below, keep only one entry to avoid drift.
  '/ops': ['owner', 'admin'],
  // Command Deck (epic command-deck): expone toda la instalación (sesiones,
  // crons, flota) — misma postura que /ops.
  '/deck': ['owner', 'admin'],
  // Capabilities (PRP 25): configuración de integraciones/skills/agentes/
  // automations/credentials — misma postura que /deck, mismo motivo (expone
  // toda la instalación, no algo que un member deba tocar).
  '/capabilities': ['owner', 'admin'],
  '/calendar': ['owner', 'admin', 'member'],
  '/draw3': ['owner', 'admin'],
  '/settings': ['owner', 'admin', 'member'],
  '/command-center': ['owner'],
  '/conversations': ['owner', 'admin', 'member'],
  '/segundo-cerebro': ['owner'],
  // owner + admin: the RLS policies and every /api/finanzas route already
  // accept admin, so owner-only here was a gate that only hid the page from
  // someone who could reach the data anyway (docs/FINANCES.md states the
  // owner/admin posture). Members are still excluded — the family's money is
  // never member-visible.
  '/finanzas': ['owner', 'admin'],
}

export function canAccessRoute(pathname: string, role: UserRole): boolean {
  if (role === 'owner') return true

  // Exact match
  const exact = ROUTE_PERMISSIONS[pathname]
  if (exact) return exact.includes(role)

  // Prefix match for dynamic routes like /draw/[id]
  for (const [route, roles] of Object.entries(ROUTE_PERMISSIONS)) {
    if (route !== '/' && pathname.startsWith(route + '/')) {
      return roles.includes(role)
    }
  }

  // Default: owner-only
  return false
}

// Rutas de aterrizaje SEGURAS: páginas reales que NO redirigen server-side.
// OJO: '/' NO va aquí — '/' hace redirect('/chat'), que desde la epic
// multi-agent ya es accesible para todos los roles (antes era owner-only y
// mandar a un no-owner a '/' formaba un loop infinito con el guard — ya no
// aplica, pero se documenta por si alguna ruta vuelve a restringirse).
// Estas rutas se quedan donde aterrizan.
const SAFE_LANDING_ROUTES = ['/board', '/calendar', '/ops', '/settings'] as const

// A dónde mandar a un usuario cuando NO puede ver la ruta actual. Devuelve la primera
// ruta segura que su rol sí puede abrir (owner nunca llega aquí: canAccessRoute=true).
export function landingRouteFor(role: UserRole): string {
  for (const route of SAFE_LANDING_ROUTES) {
    if (canAccessRoute(route, role)) return route
  }
  return '/board'
}
