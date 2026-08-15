export type { ConceptId, ConceptNodeDef, ConceptEdgeDef } from '../data/concepts'
export type { JourneyId, JourneyDef } from '../data/journeys'
export type { TourId, TourStep, TourDef } from './tour'
export type { GlossaryCoreIdeaId } from '../data/glossary'

/**
 * `/guide` tab registry (guide-glossary epic). `GuideShell` only renders a
 * tab nav when this array has more than one entry — adding `glossary`
 * here (PRP 02) is what makes the nav bar appear for the first time.
 */
export const GUIDE_TABS = ['concepts', 'glossary'] as const
export type GuideTabId = (typeof GUIDE_TABS)[number]
export const DEFAULT_GUIDE_TAB: GuideTabId = 'concepts'
