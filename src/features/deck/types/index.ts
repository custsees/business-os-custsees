/**
 * Command Deck (epic command-deck) — tipos del lado app.
 * Los tipos Deck* espejo del daemon viven en daemon/src/deck/types.ts y se
 * mantienen a mano en sync (misma convención que ScheduleTask en cron).
 */

export interface DeckSkillInfo {
  name: string
  description?: string
  category: string
  tools: string[]
  /** Contenido de SKILL.md — la guía que recibe el agente equipado. */
  prompt: string
  source: 'shipped' | 'custom'
  usedByAgents: string[]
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
  personaExcerpt: string
  skills: string[]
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
  prompt: string
  nextRun: string | null
  lastRun: string | null
  lastStatus: 'ok' | 'error' | null
  lastResultPreview: string | null
  lastResult: string | null
}

export interface DeckSessionInfo {
  chatKey: string | null
  sdkSessionId: string
  agentId: string | null
  turns: number
  toolCalls: number
  firstPrompt: string
  summary: string
  firstAt: string | null
  lastAt: string | null
  resumable: boolean
}

export interface DeckToolUsage {
  tool: string
  count: number
  lastUsedAt: string | null
  byAgent: Record<string, number>
}

export interface DeckTranscriptEntry {
  role: 'user' | 'assistant'
  text: string
  tools: string[]
  timestamp: string | null
}

export interface DeckInventory {
  scannedAt: string
  transcriptsAvailable: boolean
  skills: DeckSkillInfo[]
  agents: DeckAgentInfo[]
  crons: DeckCronInfo[]
  sessions: DeckSessionInfo[]
  toolUsage: DeckToolUsage[]
}

// ── Agregados app-side (Supabase) que el daemon no ve ────────────────────────

/** Un día de actividad (fecha en la zona CRON_TZ de la instalación, YYYY-MM-DD). */
export interface DeckActivityDay {
  date: string
  conversations: number
  cronRuns: number
  tasksCompleted: number
}

export interface DeckStreak {
  current: number
  best: number
}

export interface DeckSourceUsage {
  source: string
  count: number
}

/** Payload de GET /api/deck/overview — inventario del daemon + agregados Supabase. */
export interface DeckOverview {
  generatedAt: string
  /** true ⇒ el daemon no respondió: inventory viene null y la UI lo dice claro. */
  daemonOffline: boolean
  inventory: DeckInventory | null
  activity: DeckActivityDay[]
  streak: DeckStreak
  sourceUsage: DeckSourceUsage[]
  /** true ⇒ payload de demostración (?mock=1), no datos reales. */
  mock?: boolean
}

// ── Recall (PRP-06) ──────────────────────────────────────────────────────────

export interface RecallHit {
  id: string
  runId: string
  agentId: string | null
  source: string
  status: string
  createdAt: string
  rank: number
  promptSnippet: string
  responseSnippet: string
}

// 'skills'/'agents'/'crons' moved to /capabilities (PRP 25) — Deck is the
// observatory (what happened), Capabilities is where you configure it.
// 'conversations'/'logs' are PRP 25's replacements, folded in from /ops.
export type DeckViewId =
  | 'home'
  | 'map'
  | 'projects'
  | 'sessions'
  | 'conversations'
  | 'logs'
  | 'timeline'
  | 'recall'
