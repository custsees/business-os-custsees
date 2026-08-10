import { AsyncLocalStorage } from 'node:async_hooks'

/**
 * Rastrea la cadena de agentes de la delegación ACTUAL (A→B→A) a través de la
 * pila async — necesario porque delegate_to_agent llama runTurn() de nuevo, y
 * el daemon puede estar corriendo varios turnos concurrentes (web/Telegram/
 * cron) al mismo tiempo. Un simple contador a nivel de módulo se corrompería
 * entre turnos concurrentes; AsyncLocalStorage aísla el contexto por cadena
 * de ejecución, sin tener que pasar la cadena como parámetro explícito por
 * cada capa (el SDK no le da a un tool handler ningún contexto del turno).
 */
export const MAX_DELEGATION_DEPTH = 2

const als = new AsyncLocalStorage<string[]>()
export type DelegatedActionContext = {
  source: 'agent' | 'cron'
  actor: { kind: 'user'; userId: string } | { kind: 'channel'; channel: 'telegram' } | { kind: 'system'; reason: 'cron' }
}
const actionContextAls = new AsyncLocalStorage<DelegatedActionContext | undefined>()

/** Cadena de agentes activa (el más reciente al final). Vacía fuera de un turno. */
export function currentChain(): string[] {
  return als.getStore() ?? []
}

/** Añade `agentId` a la cadena vigente y corre `fn` con ese nuevo contexto. */
export function withDelegationHop<T>(agentId: string, fn: () => Promise<T>): Promise<T> {
  const next = [...currentChain(), agentId]
  return als.run(next, fn)
}

/** Preserves the originating trusted actor through every delegated sub-turn. */
export function withDelegatedActionContext<T>(context: DelegatedActionContext | undefined, fn: () => Promise<T>): Promise<T> {
  return actionContextAls.run(context, fn)
}

export function currentDelegatedActionContext(): DelegatedActionContext | undefined {
  return actionContextAls.getStore()
}
