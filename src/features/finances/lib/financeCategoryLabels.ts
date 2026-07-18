// Traduccion best-effort de categorias de gasto/ingreso. Las categorias son
// texto libre capturado por el agente (docs/FINANCES.md), no un enum cerrado —
// por eso el fallback es el valor crudo (nunca una key sin resolver visible al
// usuario) y solo las categorias conocidas (ver financeColors.ts) se traducen.
const KNOWN_CATEGORIES = [
  'vivienda', 'comida', 'despensa', 'transporte', 'viajes', 'salud',
  'suscripciones', 'equipo-tech', 'educacion', 'familia', 'negocio-ops',
  'ventas', 'salario', 'freelance', 'inversiones', 'otros',
] as const

export function categoryLabel(category: string, t: (key: string) => string): string {
  if ((KNOWN_CATEGORIES as readonly string[]).includes(category)) {
    return t(`categories.${category}`)
  }
  return category
}
