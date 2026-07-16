import fs from 'node:fs'
import path from 'node:path'
import { config } from '../config.js'
import { log } from '../log.js'
import type { CronJobState } from './types.js'

type StateMap = Record<string, CronJobState>

const FILE = path.join(config.DATA_DIR, 'cron-state.json')

/**
 * Estado runtime de los crons (pausa, último run) SEPARADO del config
 * declarativo — así redeployar crons.json no resetea pausas ni historial, y las
 * pausas sobreviven reinicios.
 */
class CronStateStore {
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
      log.error({ err }, 'no se pudo persistir cron-state.json')
    }
  }

  get(id: string): CronJobState {
    return this.load()[id] ?? { paused: false, lastRun: null, lastStatus: null, lastResult: null }
  }

  update(id: string, patch: Partial<CronJobState>): void {
    const map = this.load()
    map[id] = { ...this.get(id), ...patch }
    this.persist()
  }

  setPaused(id: string, paused: boolean): void {
    this.update(id, { paused })
  }
}

export const cronState = new CronStateStore()
