import { Cron } from 'croner'
import { config } from '../config.js'
import { log } from '../log.js'
import { loadCronConfig } from './config.js'
import { cronState } from './state.js'
import { runJob, isRunning } from './run-job.js'
import type { CronJobConfig, ScheduleTask } from './types.js'

class Scheduler {
  private jobs = new Map<string, CronJobConfig>()
  private crons = new Map<string, Cron>()

  start(): void {
    for (const job of loadCronConfig()) {
      this.jobs.set(job.id, job)
      if (job.enabled) this.schedule(job)
    }
    log.info({ scheduled: this.crons.size, tz: config.CRON_TZ }, 'scheduler iniciado')
  }

  private schedule(job: CronJobConfig): void {
    // croner interpreta la expresión en CRON_TZ de forma nativa.
    const cron = new Cron(job.schedule, { timezone: config.CRON_TZ, name: job.id }, () => {
      if (cronState.get(job.id).paused) return
      void runJob(job)
    })
    this.crons.set(job.id, cron)
  }

  stop(): void {
    for (const cron of this.crons.values()) cron.stop()
    this.crons.clear()
  }

  /** GET /schedule — config + próxima corrida (croner) + estado persistido. */
  list(): { tasks: ScheduleTask[]; tz: string } {
    const tasks: ScheduleTask[] = []
    for (const job of this.jobs.values()) {
      const st = cronState.get(job.id)
      const cron = this.crons.get(job.id)
      const next = cron?.nextRun() ?? null
      tasks.push({
        id: job.id,
        label: job.label,
        schedule: job.schedule,
        next_run: st.paused ? null : next ? next.toISOString() : null,
        last_run: st.lastRun,
        last_result: st.lastResult,
        status: isRunning(job.id) ? 'running' : st.paused ? 'paused' : 'active',
        prompt: job.prompt,
      })
    }
    return { tasks, tz: config.CRON_TZ }
  }

  has(id: string): boolean {
    return this.jobs.has(id)
  }

  /** Ejecuta ahora, sin importar pausa. */
  runNow(id: string): boolean {
    const job = this.jobs.get(id)
    if (!job) return false
    void runJob(job)
    return true
  }

  pause(id: string): boolean {
    if (!this.jobs.has(id)) return false
    cronState.setPaused(id, true)
    this.crons.get(id)?.pause()
    return true
  }

  resume(id: string): boolean {
    if (!this.jobs.has(id)) return false
    cronState.setPaused(id, false)
    const cron = this.crons.get(id)
    if (cron) cron.resume()
    else {
      const job = this.jobs.get(id)
      if (job) this.schedule(job)
    }
    return true
  }
}

export const scheduler = new Scheduler()
