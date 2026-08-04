import fs from 'node:fs'
import path from 'node:path'
import { config } from '../config.js'
import { log } from '../log.js'

// Estado anti-spam de usage-watch (PRP 27) — mismo idiom que
// scheduler/state.ts: un booleano "ya avisado" por ventana/rateLimitType,
// persistido en DATA_DIR para que sobreviva reinicios (un daemon que se
// reinicia justo después de avisar no debe volver a avisar de inmediato).
// La clave es el nombre de la ventana ('five_hour', 'seven_day', ...) o el
// rateLimitType de un rate_limit_event inmediato — ambos ejes comparten el
// mismo espacio de nombres porque conceptualmente son "qué ventana de cupo".

type StateMap = Record<string, boolean>

const FILE = path.join(config.DATA_DIR, 'usage-watch-state.json')

class UsageWatchStateStore {
  private map: StateMap | null = null

  private load(): StateMap {
    if (this.map) return this.map
    try {
      this.map = JSON.parse(fs.readFileSync(FILE, 'utf8')) as StateMap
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
      log.error({ err }, 'no se pudo persistir usage-watch-state.json')
    }
  }

  isAlerted(key: string): boolean {
    return this.load()[key] ?? false
  }

  setAlerted(key: string, alerted: boolean): void {
    const map = this.load()
    if (map[key] === alerted) return
    map[key] = alerted
    this.persist()
  }

  /** Copia del estado completo — para el núcleo puro (usage-watch-core.ts), que opera funcionalmente sobre un WatchState. */
  snapshot(): StateMap {
    return { ...this.load() }
  }

  /** Reemplaza el estado completo (con lo que devolvió el núcleo puro) y persiste solo si de verdad cambió algo. */
  replace(next: StateMap): void {
    const current = this.load()
    const changed = Object.keys({ ...current, ...next }).some((k) => (current[k] ?? false) !== (next[k] ?? false))
    if (!changed) return
    this.map = { ...next }
    this.persist()
  }
}

export const usageWatchState = new UsageWatchStateStore()
