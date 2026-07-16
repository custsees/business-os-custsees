import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../config.js'
import { log } from '../log.js'

interface SessionEntry {
  sdkSessionId: string
  updatedAt: string
}

type SessionMap = Record<string, SessionEntry>

/**
 * Mapeo persistente chatKey → sesión SDK.
 * chatKey = chatSessionId de Supabase | `tg:<telegramChatId>` | 'mc-web'.
 */
class SessionStore {
  private file = path.join(config.DATA_DIR, 'sessions.json')
  private map: SessionMap | null = null
  private writing: Promise<void> = Promise.resolve()

  private async load(): Promise<SessionMap> {
    if (this.map) return this.map
    try {
      this.map = JSON.parse(await fs.readFile(this.file, 'utf8')) as SessionMap
    } catch {
      this.map = {}
    }
    return this.map
  }

  private persist(): void {
    const snapshot = JSON.stringify(this.map, null, 2)
    this.writing = this.writing.then(async () => {
      const tmp = `${this.file}.tmp`
      await fs.mkdir(path.dirname(this.file), { recursive: true })
      await fs.writeFile(tmp, snapshot, 'utf8')
      await fs.rename(tmp, this.file)
    }).catch((err) => log.error({ err }, 'no se pudo persistir sessions.json'))
  }

  async get(chatKey: string): Promise<string | undefined> {
    const map = await this.load()
    return map[chatKey]?.sdkSessionId
  }

  async set(chatKey: string, sdkSessionId: string): Promise<void> {
    const map = await this.load()
    map[chatKey] = { sdkSessionId, updatedAt: new Date().toISOString() }
    this.persist()
  }

  async clear(chatKey: string): Promise<void> {
    const map = await this.load()
    if (map[chatKey]) {
      delete map[chatKey]
      this.persist()
    }
  }

  /** Lookup inverso: chatSessionId de la app vinculado a una sesión SDK. */
  async linkedChatSessionId(sdkSessionId: string): Promise<string | null> {
    const map = await this.load()
    for (const [chatKey, entry] of Object.entries(map)) {
      if (entry.sdkSessionId === sdkSessionId) return chatKey
    }
    return null
  }
}

export const sessionStore = new SessionStore()
