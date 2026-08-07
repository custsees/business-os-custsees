import type { TourDef, TourId } from '../types/tour'

/**
 * The tour registry (guided-tour epic, PRP 02).
 *
 * Anchors MUST be written as plain string literals (`anchor: 'sidebar.guide'`),
 * never composed (`` anchor: `sidebar-${x}` ``) — `anchors.test.ts` scans
 * `src/**\/*.tsx` for literal `data-tour="..."` attributes and cannot see
 * through interpolation; an interpolated anchor would silently go
 * unverified instead of failing loudly.
 *
 * Naming convention: `<surface>.<element>`, lowercase, dot-separated — e.g.
 * `autonomy.build-button`, `sidebar.guide`. The test enforces existence,
 * not naming; keep the convention by review.
 *
 * `__smoke` is throwaway scaffolding so this PRP is verifiable standalone.
 * PRP 05 deletes it, along with its i18n keys, once four real journeys make
 * it redundant — do not let it become permanent furniture.
 */
export const TOURS: readonly TourDef[] = [
  {
    id: '__smoke',
    handoff: false,
    steps: [
      // Proves anchoring + flip math against a real, always-present element.
      { id: 'sidebar-chat', anchor: 'sidebar.chat', placement: 'right' },
      // Proves the unanchored/centered path.
      { id: 'intro', anchor: null, placement: 'center' },
      // Proves cross-route navigation + click-to-advance in one step.
      { id: 'sidebar-guide', anchor: 'sidebar.guide', placement: 'right', route: '/guide', advanceOn: 'click' },
    ],
  },
]

export function getTour(id: TourId): TourDef | undefined {
  return TOURS.find((tour) => tour.id === id)
}
