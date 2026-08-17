import type { UserRole } from '@/types/database'

const ROUTE_PERMISSIONS: Record<string, UserRole[]> = {
  '/': ['owner', 'admin', 'member'],
  '/board': ['owner', 'admin', 'member'],
  '/chat': ['owner', 'admin', 'member'],
  '/activity': ['owner'],
  // '/ops', '/conversations' and '/cron' (PRP 25) are now pure redirects into
  // /deck or /capabilities — kept at the SAME role gate as whichever they
  // redirect to, so a role that can pass this gate never bounces off the
  // destination's own guard right after (RouteGuard checks the SOURCE path
  // before the page's own `redirect()` call ever runs).
  '/ops': ['owner', 'admin'],
  '/conversations': ['owner', 'admin'],
  '/cron': ['owner', 'admin'],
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
  '/segundo-cerebro': ['owner'],
  // owner + admin: the RLS policies and every /api/finanzas route already
  // accept admin, so owner-only here was a gate that only hid the page from
  // someone who could reach the data anyway (docs/FINANCES.md states the
  // owner/admin posture). Members are still excluded — the family's money is
  // never member-visible.
  '/finanzas': ['owner', 'admin'],
  // Autonomy-map epic (PRP 01): the AI job-to-be-done board. Every role
  // reads (D8) — the roadmap is meant to be shared, not owner/admin-only
  // like /deck or /capabilities. Write access (status/notes/linking) is
  // enforced server-side in /api/autonomy/* via isOwnerOrAdmin(), not here.
  '/autonomia': ['owner', 'admin', 'member'],
  // Guided tour + concept hub (guided-tour epic). Every role reads: a
  // member is exactly the person most likely to need it, and the page
  // contains no installation data — only authored explanation. Individual
  // tour STEPS are role-gated separately (PRP 03's `requiresRole`).
  '/guide': ['owner', 'admin', 'member'],
  // Mission Control (mission-control epic, PRP 02): reads real board tasks
  // via /api/tasks in PRP 04, which is itself owner/admin-only — matching
  // that gate here means a member never sees a half-broken page. Same
  // posture as /deck and /capabilities.
  '/mission-control': ['owner', 'admin'],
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
