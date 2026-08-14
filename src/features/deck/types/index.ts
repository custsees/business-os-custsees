/**
 * Command Deck (epic command-deck) — tipos del lado app.
 * Los tipos Deck* espejo del daemon viven en daemon/src/deck/types.ts y se
 * mantienen a mano en sync (misma convención que ScheduleTask en cron).
 */

export interface DeckSkillInfo {
  /** Immutable database id when this is an installation-authored skill. */
  id?: string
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

/** Safe observability projection for an app-managed Connected Action. No
 * Connection address, inputs, request template, payload, or provider output. */
export interface DeckCustomActionInfo {
  id: string
  name: string
  description: string
  provider: string
  state: string
  isActive: boolean
  directAgentIds: string[]
  usedBySkills: string[]
  originJobId: string | null
  generatedSkillId: string | null
  generatedCronId: string | null
  invocations: number
  lastUsedAt: string | null
  lastUseOk: boolean | null
}

/** One remote MCP tool this connection currently grants (dapta-mcp-integration PRP 06). Never a policy of 'restricted' — a restricted tool is never mounted (PRP 04), so it never appears here. */
export interface DeckMcpToolInfo {
  qualifiedName: string
  bareName: string
  policy: string
  invocations: number
  lastUsedAt: string | null
}

/** Safe observability projection for an active MCP connection (any provider) — no URL, header, ciphertext, provider metadata, preview token, tool input, or tool output. `packIds` is empty for a provider with no capability-pack concept (only Dapta has one today). */
export interface DeckMcpConnectionInfo {
  id: string
  provider: string
  displayName: string
  state: 'active' | 'warning'
  packIds: string[]
  allowedTools: DeckMcpToolInfo[]
  directAgentIds: string[]
  usedBySkills: string[]
  /**
   * agent-mcp-equipment PRP 05 — one entry per id in `directAgentIds`
   * (same role-filtered set, never leaked beyond it), each agent's
   * `effectiveToolsForAgent(...).length` for THIS connection: the
   * workspace's `allowedTools` intersected with that agent's own
   * `mcp_tool_grants` narrowing, if any. Never the raw
   * `allowedTools.length` — that would overstate what an agent with a
   * narrowed grant can actually call. The Deck map's agent→connection edge
   * labels read from here so they can never claim a bigger number than
   * PRP 01's own intersection would allow.
   */
  effectiveToolCountByAgentId: Record<string, number>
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
  customActions: DeckCustomActionInfo[]
  /** Absent (undefined) on an inventory payload from before PRP 06 shipped (e.g. a mocked/older fixture) — always present on a live overview response. */
  mcpConnections?: DeckMcpConnectionInfo[]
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

// ── Consumo / cupo (PRP 27) ──────────────────────────────────────────────────
//
// El titular es el CUPO (ventanas de 5h/7d de la suscripción), no el dólar:
// esta instalación se autentica con CLAUDE_CODE_OAUTH_TOKEN, así que
// `costUsdEquivalent` es "lo que costaría a tarifas de API", nunca un cargo
// real. Ver docs/COMMAND-DECK.md para el porqué completo.

export interface DeckUsageWindow {
  /** 'five_hour' | 'seven_day' | 'seven_day_opus' | 'seven_day_sonnet' | 'seven_day_oauth_apps' | el nombre de un model_scoped. */
  window: string
  utilization: number | null
  resetsAt: string | null
}

export interface DeckUsageLastEvent {
  status: 'allowed' | 'allowed_warning' | 'rejected'
  rateLimitType?: string
  utilization?: number
  resetsAt?: number
  receivedAt: string
}

export interface DeckUsageLimits {
  /** false ⇒ no hay dato de cupo (ver `reason`) — NUNCA implica "cupo en 0". */
  available: boolean
  reason?: 'no-subscription' | 'sdk-unsupported' | 'probe-failed'
  subscriptionType: string | null
  rateLimits: DeckUsageWindow[]
  fetchedAt: string
  lastEvent: DeckUsageLastEvent | null
}

export interface DeckUsageModelBreakdown {
  model: string
  runs: number
  costUsdEquivalent: number
  totalInputTokens: number
  outputTokens: number
}

export interface DeckUsageSourceBreakdown {
  source: string
  runs: number
  costUsdEquivalent: number
}

export interface DeckUsageJobBreakdown {
  jobId: string
  runs: number
  costUsdEquivalent: number
}

/** Payload de GET /api/deck/usage. */
export interface DeckUsage {
  /** null ⇒ el daemon no respondió — el resto del payload (Supabase) sigue siendo válido. */
  limits: DeckUsageLimits | null
  window: { from: string; to: string; days: number }
  totals: {
    costUsdEquivalent: number
    /** input_tokens + cache_read + cache_creation — nunca solo input_tokens (PRP 27). */
    totalInputTokens: number
    outputTokens: number
    runs: number
  }
  byModel: DeckUsageModelBreakdown[]
  bySource: DeckUsageSourceBreakdown[]
  byJob: DeckUsageJobBreakdown[]
  coverage: {
    /** Filas en la ventana con un blob de usage no vacío. */
    runsWithUsage: number
    /** Filas en la ventana SIN usage — el total de arriba es un PISO, no el total real. */
    runsWithoutUsage: number
    erroredRuns: number
    /** true ⇒ la ventana tenía más de HARD_CAP_ROWS filas y se cortó — el total es un piso aún más bajo de lo normal. */
    truncated: boolean
  }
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
  | 'usage'
  | 'recall'
