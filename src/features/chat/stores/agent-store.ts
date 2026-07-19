import { create } from 'zustand'

// ─── Agente elegido para el turno ──────────────────────────────────────────
//
// null = sin selección explícita: el server resuelve el default de la
// política del rol (src/lib/agent-access.ts) o el de la conversación ya
// pinneada. Mismo motivo que model-store.ts: un solo store evita
// prop-drilling entre el header (AgentPicker) y useChat (que la manda en
// cada turno).

interface AgentState {
  agentId: string | null
  setAgentId: (agentId: string | null) => void
}

export const useAgentStore = create<AgentState>((set) => ({
  agentId: null,
  setAgentId: (agentId) => set({ agentId }),
}))
