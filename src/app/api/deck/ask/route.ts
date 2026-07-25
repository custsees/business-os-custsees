import { NextResponse } from 'next/server'
import { requireDeckUser } from '@/lib/deck-auth'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

const CLAUDECLAW_URL = process.env.CLAUDECLAW_URL ?? 'http://localhost:3099'
const CLAUDECLAW_TOKEN = process.env.OPENCLAW_GATEWAY_TOKEN ?? ''

const enc = new TextEncoder()
const sse = (data: unknown) => enc.encode(`data: ${JSON.stringify(data)}\n\n`)

/**
 * Recall — Ask mode (PRP-06). Browser-only proxy to the daemon's existing
 * POST /synthesize (one-shot ephemeral turn, no session persisted — same
 * primitive /api/cerebro/synthesize uses). No new daemon route needed: the
 * default agent already resolves with `search_history` in its allowlist
 * (BUSINESS_OS_TOOL_IDS), so wrapping the question in an instruction to
 * search first is enough — the model decides when/how many times to call it.
 */
function buildPrompt(question: string): string {
  return [
    'Eres el operador de este Business OS. El humano quiere recuperar contexto de',
    'conversaciones pasadas de esta instalación. Usa la herramienta search_history',
    '(puedes llamarla más de una vez, con distintas palabras clave, si la primera',
    'búsqueda no basta) para encontrar la sesión o sesiones relevantes ANTES de',
    'responder. Responde en el idioma de la pregunta. Si encontraste sesiones',
    'relevantes, cita su fecha y resume qué pasó en cada una. Si no encontraste',
    'nada relevante, dilo con honestidad — no inventes contenido de conversaciones',
    'que no existen.',
    '',
    `Pregunta: ${question}`,
  ].join('\n')
}

export async function POST(request: Request) {
  const { error } = await requireDeckUser()
  if (error) return error

  let body: { question?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'bad_json' }, { status: 400 })
  }
  const question = typeof body.question === 'string' ? body.question.trim().slice(0, 2000) : ''
  if (!question) return NextResponse.json({ error: 'empty_question' }, { status: 400 })

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const close = () => {
        try {
          controller.enqueue(enc.encode('data: [DONE]\n\n'))
          controller.close()
        } catch {
          /* ya cerrado */
        }
      }
      if (!CLAUDECLAW_TOKEN) {
        controller.enqueue(sse({ type: 'error', message: 'OPENCLAW_GATEWAY_TOKEN no configurado.' }))
        close()
        return
      }
      try {
        const upstream = await fetch(`${CLAUDECLAW_URL}/synthesize`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${CLAUDECLAW_TOKEN}` },
          body: JSON.stringify({ prompt: buildPrompt(question) }),
          signal: request.signal,
        })
        if (!upstream.ok || !upstream.body) {
          controller.enqueue(sse({ type: 'error', message: `Daemon no disponible (HTTP ${upstream.status}).` }))
          close()
          return
        }
        const reader = upstream.body.getReader()
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          controller.enqueue(value) // passthrough: mismo formato SSE que /synthesize
        }
        try {
          controller.close()
        } catch {
          /* ya cerrado */
        }
      } catch {
        controller.enqueue(sse({ type: 'error', message: 'Daemon inalcanzable.' }))
        close()
      }
    },
  })

  return new Response(stream, {
    headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' },
  })
}
