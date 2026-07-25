import { route, json } from '../server.js'
import { buildInventory } from '../../deck/inventory.js'
import { readNormalizedTranscript } from '../../deck/transcripts.js'

/**
 * Command Deck (PRP-01). Autenticación: el bearer compartido, como toda ruta
 * del daemon (server.ts). El browser jamás llega aquí — solo la app,
 * server-to-server.
 *
 * Nota vs. el PRP: el transcript se clavea por sdkSessionId (no chatKey) —
 * todo DeckSessionInfo lo trae, mientras que chatKey puede ser null para
 * transcripts ya no mapeados.
 */
export function registerDeckRoutes(): void {
  route('GET', '/deck/inventory', async (_req, res) => {
    json(res, 200, await buildInventory())
  })

  // Re-scan forzado (botón del deck): tira la caché y reconstruye todo.
  route('POST', '/deck/scan', async (_req, res) => {
    json(res, 200, await buildInventory({ force: true }))
  })

  route('GET', '/deck/sessions/:sessionId/transcript', async (_req, res, params) => {
    const transcript = await readNormalizedTranscript(params.sessionId)
    if (transcript === 'missing') {
      json(res, 404, { error: `transcript no encontrado: ${params.sessionId}` })
      return
    }
    json(res, 200, { sessionId: params.sessionId, entries: transcript })
  })
}
