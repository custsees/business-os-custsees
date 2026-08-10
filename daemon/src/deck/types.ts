/**
 * Command Deck (epic command-deck, PRP-01) — contratos del inventario que el
 * daemon expone en GET /deck/inventory. La app tiene un espejo de estas formas
 * en src/features/deck/types (mantenidos a mano en sync, igual que schedule).
 */

export interface DeckSkillInfo {
  name: string
  description?: string
  /** Campo opcional de skill.json; ausente ⇒ 'general'. Eje para filtros/gráficas. */
  category: string
  tools: string[]
  /** Contenido de SKILL.md — lo que el agente equipado recibe como guía (modal de la Library). */
  prompt: string
  /** 'shipped' = viene con el repo (ejemplos committeados); 'custom' = agregado por esta instalación. */
  source: 'shipped' | 'custom'
  usedByAgents: string[]
  /**
   * Invocaciones = usos de las tools que este skill otorga, contados en los
   * transcripts SDK. Aproximación honesta: los skills del daemon son fragmentos
   * de prompt + grants de tools, no "Skill tools" invocables por sí mismos.
   */
  invocations: number
  lastInvokedAt: string | null
}

export interface DeckAgentInfo {
  id: string
  name: string
  description?: string
  model: string
  effort: string
  isDefault: boolean
  /** Primeros ~400 chars de la persona — suficiente para el modal sin arrastrar prompts completos. */
  personaExcerpt: string
  skills: string[]
  /** effectiveAllowedTools ya resueltas (registry.ts) — la verdad operativa, no la declaración cruda. */
  tools: string[]
  canDelegateTo: string[]
  sessions: number
  lastActiveAt: string | null
}

export interface DeckCronInfo {
  id: string
  label?: string
  schedule: string
  agentId?: string
  status: 'active' | 'paused' | 'running'
  /** Instrucción que corre el job (modal de la Library). */
  prompt: string
  nextRun: string | null
  lastRun: string | null
  lastStatus: 'ok' | 'error' | null
  lastResultPreview: string | null
  /** Resultado completo del último run (capado a 4000 chars para el modal). */
  lastResult: string | null
}

export interface DeckSessionInfo {
  /** chatKey del mapa de sesiones del daemon; null si el transcript ya no está mapeado. */
  chatKey: string | null
  sdkSessionId: string
  agentId: string | null
  turns: number
  toolCalls: number
  firstPrompt: string
  summary: string
  firstAt: string | null
  lastAt: string | null
  /** true ⇔ sigue mapeado en sessions.json — /chat puede continuar esta conversación. */
  resumable: boolean
}

export interface DeckToolUsage {
  tool: string
  count: number
  lastUsedAt: string | null
  /** agentId → conteo (atribución vía el mapa chatKey→agente; 'unknown' si el transcript no está mapeado). */
  byAgent: Record<string, number>
}

/** Public, read-only Connected Action summary. Connection addresses, inputs,
 * templates, invocation arguments, and response bodies are deliberately not
 * representable in this Deck contract. */
export interface DeckCustomActionInfo {
  id: string
  name: string
  description: string
  provider: string
  state: 'active'
  isActive: true
  directAgentIds: string[]
  usedBySkills: string[]
  originJobId: null
  generatedSkillId: null
  generatedCronId: null
  invocations: number
  lastUsedAt: string | null
  lastUseOk: null
}

/**
 * Entrada normalizada del visor de transcripts (PRP-05 la consume). A propósito
 * SIN payloads crudos de tools — solo nombres: mantiene secretos/ruido fuera
 * de la UI.
 */
export interface DeckTranscriptEntry {
  role: 'user' | 'assistant'
  text: string
  tools: string[]
  timestamp: string | null
}

export interface DeckInventory {
  scannedAt: string
  /** false ⇒ el SDK no encontró transcripts: conteos de uso en 0, jamás inventados. */
  transcriptsAvailable: boolean
  skills: DeckSkillInfo[]
  agents: DeckAgentInfo[]
  crons: DeckCronInfo[]
  sessions: DeckSessionInfo[]
  toolUsage: DeckToolUsage[]
  customActions: DeckCustomActionInfo[]
}
