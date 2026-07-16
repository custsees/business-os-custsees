import type { ServerResponse } from 'node:http'

const KEEPALIVE_MS = 15_000

/**
 * Escritor SSE con el formato exacto que consume la app:
 * frames `data: {json}\n\n`, keepalives como comentarios SSE (`:ka\n\n`)
 * y terminador `data: [DONE]\n\n`.
 */
export class SseWriter {
  private closed = false
  private keepalive: NodeJS.Timeout

  constructor(private res: ServerResponse) {
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    })
    this.keepalive = setInterval(() => {
      if (!this.closed) this.res.write(':ka\n\n')
    }, KEEPALIVE_MS)
    res.on('close', () => {
      this.closed = true
      clearInterval(this.keepalive)
    })
  }

  frame(obj: unknown): void {
    if (this.closed) return
    this.res.write(`data: ${JSON.stringify(obj)}\n\n`)
  }

  done(): void {
    if (!this.closed) {
      this.res.write('data: [DONE]\n\n')
      this.res.end()
    }
    this.closed = true
    clearInterval(this.keepalive)
  }

  get isClosed(): boolean {
    return this.closed
  }
}
