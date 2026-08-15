export type { ConceptId, ConceptNodeDef, ConceptEdgeDef } from '../data/concepts'
export type { JourneyId, JourneyDef } from '../data/journeys'
export type { TourId, TourStep, TourDef } from './tour'

/**
 * `/guide` tab registry (guide-glossary epic, PRP 01). Deliberately just
 * `concepts` for now — PRP 02 adds `glossary`. `GuideShell` only renders a
 * tab nav when this array has more than one entry, so this single-line
 * addition is what makes the nav bar appear for the first time.
 */
export const GUIDE_TABS = ['concepts'] as const
export type GuideTabId = (typeof GUIDE_TABS)[number]
export const DEFAULT_GUIDE_TAB: GuideTabId = 'concepts'
