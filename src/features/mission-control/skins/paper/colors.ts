import type { FixtureSource, FixtureTaskStatus } from '../../types'

/**
 * Paper skin's colour mapping (mission-control-skins epic, PRP 02) — local
 * to this skin, not shared. Colour encodes SOURCE identity here, never
 * status (see `skin.css`'s header comment for why): each source owns one
 * hue, used consistently in filter chips, task-card edges, and bento tile
 * icons.
 */
export const PAPER_SOURCE_EDGE: Record<FixtureSource, string> = {
  slack: 'var(--mc-violet)',
  gmail: 'var(--mc-coral)',
  calendar: 'var(--mc-cobalt)',
  manual: 'var(--mc-chartreuse)',
}

/**
 * Lane/status edge colour. Status is otherwise carried by form (edge
 * weight, the pressed-into-paper Done treatment, the struck-through
 * title) — only `urgent` gets a hue of its own (magenta), deliberately one
 * no source uses, so it can never collide with a task's own source edge.
 */
export const PAPER_STATUS_EDGE: Record<FixtureTaskStatus, string> = {
  urgent: 'var(--mc-magenta)',
  todo: 'var(--mc-neutral)',
  blocked: 'var(--mc-butter)',
  backlog: 'var(--mc-lilac)',
  done: 'var(--mc-neutral)',
}
