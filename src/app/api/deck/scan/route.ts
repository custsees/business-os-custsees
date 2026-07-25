import { requireDeckUser } from '@/lib/deck-auth'
import { forwardToDaemon } from '@/lib/daemon-proxy'

export const runtime = 'nodejs'

// Re-scan forzado del inventario (botón del deck) — el daemon tira su caché de
// transcripts y reconstruye; devuelve el inventario fresco.
export async function POST() {
  const { error } = await requireDeckUser()
  if (error) return error
  return forwardToDaemon('/deck/scan', { method: 'POST' })
}
