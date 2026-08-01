import type { Autonomy } from '../../data'

/**
 * Maps the autonomy string to its visual encoding properties for the Radial Map view.
 * Note: Map encoding is inverted compared to the Chart view.
 * - Autonomous: solid ivory
 * - Assisted: 7% ivory fill, full ivory outline
 * - Manual: 3% ivory fill, no outline
 */
export function getMapNodeTheme(autonomy: Autonomy) {
  switch (autonomy) {
    case 'autonomous':
      return {
        fill: 'var(--ivory)',
        stroke: 'var(--ivory)',
        opacity: 1,
      }
    case 'assisted':
      return {
        fill: 'color-mix(in srgb, var(--ivory) 7%, transparent)',
        stroke: 'var(--ivory)',
        opacity: 1,
      }
    case 'manual':
    default:
      return {
        fill: 'color-mix(in srgb, var(--ivory) 3%, transparent)',
        stroke: 'transparent',
        opacity: 0.5,
      }
  }
}
