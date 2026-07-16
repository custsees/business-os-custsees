import fs from 'node:fs'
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
