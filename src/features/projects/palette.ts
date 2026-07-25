// Curated project color palette (PRP 16). Stored as hex on projects.color, the
// same way labels.color works. The palette is enforced in the UI swatch grid and
// validated server-side (zod) — the DB column itself stays a free text so old
// rows never break a migration. Shared by the API route and the UI so both agree.
export interface ProjectColor {
  token: string
  hex: string
}

export const PROJECT_COLORS: ProjectColor[] = [
  { token: 'emerald', hex: '#10b981' },
  { token: 'sapphire', hex: '#2563eb' },
  { token: 'ruby', hex: '#dc2626' },
  { token: 'lavender', hex: '#7c3aed' },
  { token: 'gold', hex: '#f59e0b' },
  { token: 'cyan', hex: '#06b6d4' },
  { token: 'rose', hex: '#f43f5e' },
  { token: 'amber', hex: '#d97706' },
  { token: 'teal', hex: '#14b8a6' },
  { token: 'indigo', hex: '#6366f1' },
]

export const PROJECT_COLOR_HEXES: string[] = PROJECT_COLORS.map((c) => c.hex)
export const DEFAULT_PROJECT_COLOR = '#6366f1'

export function isValidProjectColor(hex: string): boolean {
  return PROJECT_COLOR_HEXES.includes(hex)
}
