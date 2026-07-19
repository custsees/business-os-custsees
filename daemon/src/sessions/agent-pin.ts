import fs from 'node:fs'
import path from 'node:path'
import { config } from '../config.js'
import { log } from '../log.js'

type PinMap = Record<string, string>

const FILE = path.join(config.DATA_DIR, 'agent-pins.json')

/**
 * Agente seleccionado por `/use <id>`, persistido por chatKey BASE (para
 * Telegram, sin el sufijo de agente — ver channels/telegram/handlers.ts, que
 * deriva su chatKey compuesto `tg:<chatId>:<agentId>` de este pin). Separado
 * de sessions/store.ts (que mapea chatKey → sesión SDK) a propósito: son dos
 * conceptos distintos. Restart-safe por diseño (archivo, no memoria) — igual
 * que scheduler/state.ts.
 */
class AgentPinStore {
  private map: PinMap | null = null

  private load(): PinMap {
    if (this.map) return this.map
    try {
      this.map = JSON.parse(fs.readFileSync(FILE, 'utf8')) as PinMap
    } catch {
      this.map = {}
    }
    return this.map
  }

  private persist(): void {
    try {
      fs.mkdirSync(path.dirname(FILE), { recursive: true })
      fs.writeFileSync(FILE, JSON.stringify(this.map, null, 2), 'utf8')
    } catch (err) {
      log.error({ err }, 'no se pudo persistir agent-pins.json')
    }
  }

  get(pinKey: string): string | undefined {
    return this.load()[pinKey]
  }

  set(pinKey: string, agentId: string): void {
    const map = this.load()
    map[pinKey] = agentId
    this.persist()
  }

  clear(pinKey: string): void {
    const map = this.load()
    if (map[pinKey]) {
      delete map[pinKey]
      this.persist()
    }
  }
}

export const agentPinStore = new AgentPinStore()
