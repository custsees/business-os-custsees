import fs from 'node:fs'
import path from 'node:path'
import { config } from '../config.js'
import { log } from '../log.js'
import { cronJobSchema, type CronJobConfig } from './types.js'

/** Carga y valida crons.json (CRON_CONFIG). Si no existe, lista vacía. */
export function loadCronConfig(): CronJobConfig[] {
  if (!fs.existsSync(config.CRON_CONFIG)) {
    log.info({ path: config.CRON_CONFIG }, 'sin crons.json — scheduler vacío')
    return []
  }
  try {
    const raw = JSON.parse(fs.readFileSync(config.CRON_CONFIG, 'utf8'))
    const arr = Array.isArray(raw) ? raw : Array.isArray(raw?.jobs) ? raw.jobs : []
    const jobs: CronJobConfig[] = []
    const seen = new Set<string>()
    for (const entry of arr) {
      const parsed = cronJobSchema.safeParse(entry)
      if (!parsed.success) {
        log.warn({ entry, issues: parsed.error.issues }, 'job de cron inválido — se ignora')
        continue
      }
      if (seen.has(parsed.data.id)) {
        log.warn({ id: parsed.data.id }, 'id de cron duplicado — se ignora')
        continue
      }
      seen.add(parsed.data.id)
      jobs.push(parsed.data)
    }
    log.info({ count: jobs.length, path: config.CRON_CONFIG }, 'crons cargados')
    return jobs
  } catch (err) {
    log.error({ err, path: config.CRON_CONFIG }, 'no se pudo leer crons.json')
    return []
  }
}

/**
 * Persiste la lista completa de jobs a crons.json (mismo formato `{ jobs: [...] }`
 * que crons.example.json). Escritura atómica: escribe a un tmp file y hace
 * rename encima del original, así un crash a mitad de escritura nunca deja el
 * archivo truncado/corrupto — crons.json es editable a mano, a diferencia de
 * cron-state.json (state.ts) que nunca lo es.
 */
export function writeCronConfig(jobs: CronJobConfig[]): void {
  const tmpPath = `${config.CRON_CONFIG}.tmp`
  const payload = JSON.stringify({ jobs }, null, 2)
  fs.mkdirSync(path.dirname(config.CRON_CONFIG), { recursive: true })
  fs.writeFileSync(tmpPath, payload, 'utf8')
  fs.renameSync(tmpPath, config.CRON_CONFIG)
}
