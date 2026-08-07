/** Routes where an unprompted offer would be actively wrong: auth screens
 * (nobody is "in the app" yet) and /guide itself (the offer would be
 * redundant with the page the user is already looking at). */
const EXCLUDED_ROUTES = new Set(['/login', '/signup', '/guide'])

export interface AutoStartContext {
  /** `guide` module on, AND its settings.autoStart !== false. */
  moduleEnabled: boolean
  /** The per-user "show guided tours" toggle (tour-progress.ts's enabled()). */
  toursEnabledForUser: boolean
  /** TourProgressStore.completed().length > 0 */
  hasCompletedAny: boolean
  /** A previous "Not now" was recorded. */
  hasDismissed: boolean
  isMobile: boolean
  pathname: string
}

/** Pure predicate behind the first-run auto-*offer* (decision 6, softened
 * per PRP 04 §5 from auto-*start*: a dismissible prompt, never an
 * unprompted overlay — the single most-complained-about pattern in this
 * product category). All five conditions are explicit inputs so this is
 * testable without touching localStorage, useModules, or the router. */
export function shouldOfferTour(ctx: AutoStartContext): boolean {
  if (!ctx.moduleEnabled) return false
  if (!ctx.toursEnabledForUser) return false
  if (ctx.hasCompletedAny || ctx.hasDismissed) return false
  if (ctx.isMobile) return false
  if (EXCLUDED_ROUTES.has(ctx.pathname)) return false
  return true
}
