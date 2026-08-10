import { z } from 'zod'
import { tool } from '@anthropic-ai/claude-agent-sdk'
import { log } from '../../log.js'
import { reportStart, reportEnd, reportError } from '../../mc/events.js'
import { currentChain, currentDelegatedActionContext, MAX_DELEGATION_DEPTH } from '../delegation-context.js'

// registry.js NO se importa arriba a propósito: registry.ts importa
// tools/index.ts (para el techo de tools/qualifyToolId), que importa este
// archivo — un import estático de vuelta sería circular. Igual que engine.js
// abajo, se resuelve dinámicamente dentro del handler.

function reject(error: string) {
  return { content: [{ type: 'text' as const, text: JSON.stringify({ ok: false, error }) }] }
}

export const delegateToAgentTool = tool(
  'delegate_to_agent',
  'Delega una subtarea a OTRO agente del registro y devuelve su respuesta final. ' +
    'Solo funciona con agentes explícitamente permitidos (canDelegateTo) — no es un atajo ' +
    'para escapar tu propio scope de tools.',
  {
    agentId: z.string().describe('id del agente destino (ver /agents o el tool /agents)'),
    task: z.string().describe('la subtarea a delegar, en lenguaje natural'),
    context: z.string().optional().describe('contexto adicional relevante para el agente destino'),
  },
  async (args) => {
    const { registry } = await import('../registry.js')
    const chain = currentChain()
    const callerId = chain.at(-1)
    const caller = callerId ? registry.resolve(callerId) : undefined

    if (!caller || !caller.canDelegateTo?.includes(args.agentId)) {
      return reject(`delegación no permitida: ${callerId ?? 'desconocido'} → ${args.agentId} (revisa canDelegateTo en agents.json)`)
    }
    if (!registry.exists(args.agentId)) {
      return reject(`agente desconocido: ${args.agentId}`)
    }
    if (chain.includes(args.agentId)) {
      return reject(`ciclo de delegación detectado: ${[...chain, args.agentId].join(' → ')}`)
    }
    if (chain.length >= MAX_DELEGATION_DEPTH) {
      return reject(`profundidad máxima de delegación (${MAX_DELEGATION_DEPTH}) alcanzada: ${chain.join(' → ')}`)
    }

    // Import dinámico: engine.ts depende de este archivo (vía tools/index.ts,
    // para el allowedTools/mcpServers de CADA turno) — un import estático de
    // engine.js aquí arriba sería circular.
    const { runTurn } = await import('../engine.js')

    const runId = `delegate-${callerId}-${args.agentId}-${Date.now()}`
    await reportStart({ runId, source: 'business-os', prompt: args.task, agentId: args.agentId, delegatedBy: callerId })

    const result = await runTurn({
      chatKey: runId,
      message: args.task,
      context: args.context,
      agentId: args.agentId,
      ephemeral: true,
      actionContext: currentDelegatedActionContext(),
      onEvent: () => {},
    })

    if (result.errored) {
      log.warn({ from: callerId, to: args.agentId }, 'delegate_to_agent: sub-turno falló')
      await reportError({ runId, source: 'business-os', prompt: args.task, error: result.text || 'error', agentId: args.agentId, delegatedBy: callerId })
      return reject(result.text || 'el agente delegado falló')
    }

    await reportEnd({ runId, source: 'business-os', prompt: args.task, response: result.text, usage: result.usage, agentId: args.agentId, delegatedBy: callerId })
    return { content: [{ type: 'text', text: JSON.stringify({ ok: true, response: result.text }) }] }
  },
  { annotations: { title: 'Delegar a otro agente' } },
)
