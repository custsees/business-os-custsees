import { requireDeckUser } from '@/lib/deck-auth'
import { forwardToDaemon } from '@/lib/daemon-proxy'

export const runtime = 'nodejs'

// Transcript normalizado de una sesión SDK (por sdkSessionId) — proxy directo
// al daemon; el browser jamás habla con el daemon.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ sessionId: string }> },
) {
  const { error } = await requireDeckUser()
  if (error) return error
  const { sessionId } = await params
  return forwardToDaemon(`/deck/sessions/${encodeURIComponent(sessionId)}/transcript`, { method: 'GET' })
}
