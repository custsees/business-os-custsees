// Catálogo de modelos — módulo hoja, deliberadamente sin import de config.js
// (mismo motivo que registry-core.ts: config.ts exige OPENCLAW_GATEWAY_TOKEN
// sin default y falla al importarse sin él; config.ts necesita DEFAULT_MODEL
// como su propio default, así que el ciclo solo se rompe si este archivo no
// depende de config.ts). Ver PRPs/completed/26-model-catalog-freshness.md.
//
// Este es el ÚNICO lugar del repo donde un id de modelo curado debería
// escribirse a mano — model-discovery.ts añade lo que la API de Anthropic
// reporte más nuevo que lo de aquí, así que la próxima generación no exige
// tocar este archivo el mismo día que sale (solo cuando alguien quiera
// promoverla a curada, con descripción y orden propios).

export interface ModelEntry {
  value: string
  displayName: string
  supportsEffort?: boolean
  /** 'curated' = de esta lista, con copy propia; 'discovered' = la trajo la API y no está curada todavía. */
  origin: 'curated' | 'discovered'
  /** Generación anterior: sigue siendo elegible y se renderiza, pero no se recomienda como default para agentes nuevos. */
  legacy?: boolean
}

/**
 * El default de fábrica. ÚNICO lugar donde se escribe — daemon/src/config.ts
 * lo usa como default de AGENT_MODEL, y una instalación existente con su
 * propio AGENT_MODEL en .env nunca se mueve por un cambio aquí.
 */
export const DEFAULT_MODEL = 'claude-opus-5'

// Sin ANTHROPIC_API_KEY a mano en el momento de escribir esto (PRP 26, paso 0
// de Verificación) — el roster se armó contra los ids que este mismo entorno
// de ejecución declara como canónicos, no inventados. Un daemon con llave real
// corrige cualquier cosa que haya cambiado vía el descubrimiento en vivo
// (model-discovery.ts) sin que nadie tenga que volver a editar esto.
export const CURATED_MODELS: ModelEntry[] = [
  { value: 'claude-opus-5', displayName: 'Opus 5', supportsEffort: true, origin: 'curated' },
  { value: 'claude-fable-5', displayName: 'Fable 5', supportsEffort: true, origin: 'curated' },
  { value: 'claude-sonnet-5', displayName: 'Sonnet 5', supportsEffort: true, origin: 'curated' },
  { value: 'claude-haiku-4-5-20251001', displayName: 'Haiku 4.5', supportsEffort: false, origin: 'curated' },
  { value: 'claude-opus-4-8', displayName: 'Opus 4.8', supportsEffort: true, origin: 'curated', legacy: true },
]
