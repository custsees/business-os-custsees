import type { FixtureSource, FixtureTaskStatus } from '../../types'

/**
 * HUD skin's colour mapping (mission-control-skins epic, PRP 04) — local
 * to this skin. Status keeps the app's own semantic colours (error/warning/
 * success), consistent with how the rest of the app already uses them;
 * source identity gets four hues distinct from the app's primary/gold
 * accents so a task's origin reads at a glance without colliding with the
 * active palette.
 */
export const HUD_SOURCE_HUE: Record<FixtureSource, string> = {
  slack: 'var(--mc-slack-rgb)',
  gmail: 'var(--mc-gmail-rgb)',
  calendar: 'var(--mc-calendar-rgb)',
  manual: 'var(--gold-rgb)',
}

export const HUD_STATUS_HUE: Record<FixtureTaskStatus, string> = {
  urgent: 'var(--mc-error-rgb)',
  todo: 'var(--primary-rgb)',
  blocked: 'var(--mc-warning-rgb)',
  backlog: 'var(--foreground-rgb)',
  done: 'var(--mc-success-rgb)',
}
