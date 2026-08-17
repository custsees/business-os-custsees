import type { FixtureSource, FixtureTaskStatus } from '../../types'

/**
 * Widgets skin's colour mapping (mission-control-skins epic, PRP 03) —
 * local to this skin, not shared. Unlike Paper, this skin keeps SEMANTIC
 * STATUS colour (Apple's own system does exactly this — red/orange/green
 * mean things) alongside a separate source identity colour: a task board
 * lane is coloured by status, while each task's own source dot stays
 * source-coloured. The two vocabularies can share a hue (Calendar's red and
 * Urgent's red both exist) without being the same *use* of colour — matches
 * the approved concept as designed, and the on-page text label next to
 * every source dot is what carries the reading, not colour alone.
 */
export const WIDGETS_SOURCE_HUE: Record<FixtureSource, string> = {
  slack: 'var(--mc-green)',
  gmail: 'var(--mc-blue)',
  calendar: 'var(--mc-red)',
  manual: 'var(--mc-orange)',
}

export const WIDGETS_STATUS_HUE: Record<FixtureTaskStatus, string> = {
  urgent: 'var(--mc-red)',
  todo: 'var(--mc-indigo)',
  blocked: 'var(--mc-orange)',
  backlog: 'var(--mc-neutral)',
  done: 'var(--mc-green)',
}
