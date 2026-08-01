import type { Autonomy } from '../../data'

export function getMapNodeTheme(autonomy: Autonomy) {
  switch (autonomy) {
    case 'autonomous':
      return {
        fill: 'var(--ivory)',
        stroke: 'color-mix(in srgb, var(--ivory) 25%, transparent)',
        strokeWidth: '1px',
        opacity: 1,
        iconColor: '#181a24', // --badge-glyph
        shadow: '0 4px 18px rgba(0,0,0,.5)',
      }
    case 'assisted':
      return {
        fill: 'color-mix(in srgb, var(--ivory) 7%, transparent)',
        stroke: 'color-mix(in srgb, var(--ivory) 70%, transparent)',
        strokeWidth: '1.5px',
        opacity: 1,
        iconColor: 'var(--ivory)',
        shadow: 'none',
      }
    case 'manual':
    default:
      return {
        fill: 'color-mix(in srgb, var(--ivory) 3%, transparent)',
        stroke: 'color-mix(in srgb, var(--ivory) 18%, transparent)',
        strokeWidth: '1.5px',
        opacity: 1,
        iconColor: 'color-mix(in srgb, var(--ivory) 60%, transparent)',
        shadow: 'none',
      }
  }
}

