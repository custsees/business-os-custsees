import type { Autonomy } from '../../data'

export function getMapNodeTheme(autonomy: Autonomy) {
  switch (autonomy) {
    case 'autonomous':
      return {
        fill: 'var(--foreground)',
        stroke: 'color-mix(in srgb, var(--foreground) 30%, transparent)',
        strokeWidth: '1.5px',
        opacity: 1,
        iconColor: 'var(--background)',
        shadow: '0 4px 18px rgba(0,0,0,.35)',
      }
    case 'assisted':
      return {
        fill: 'color-mix(in srgb, var(--foreground) 10%, transparent)',
        stroke: 'color-mix(in srgb, var(--foreground) 75%, transparent)',
        strokeWidth: '1.5px',
        opacity: 1,
        iconColor: 'var(--foreground)',
        shadow: 'none',
      }
    case 'manual':
    default:
      return {
        fill: 'color-mix(in srgb, var(--foreground) 4%, transparent)',
        stroke: 'color-mix(in srgb, var(--foreground) 30%, transparent)',
        strokeWidth: '1.5px',
        opacity: 1,
        iconColor: 'color-mix(in srgb, var(--foreground) 70%, transparent)',
        shadow: 'none',
      }
  }
}

