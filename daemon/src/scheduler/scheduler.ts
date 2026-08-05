import { Cron } from 'croner'
import { config } from '../config.js'
import { log } from '../log.js'
import { registry } from '../agent/registry.js'
import { loadCronConfig, writeCronConfig } from './config.js'
import { cronState } from './state.js'
import { runJob, isRunning } from './run-job.js'
import { cronJobSchema, telegramDestinations, matchesAutonomyMode, type CronJobConfig, type ScheduleTask } from './types.js'

export type MutationResult =
  | { ok: true }
  | { ok: false; status: number; error: string }

/** Lanza si `schedule` no es una expresión cron válida en `tz`. No registra callback — solo parsea. */
function assertValidSchedule(schedule: string, tz: string): void {
  new Cron(schedule, { timezone: tz }).stop()
}

class Scheduler {
  private jobs = new Map<string, CronJobConfig>()
  private crons = new Map<string, Cron>()

  start(): void {
    for (const job of loadCronConfig()) {
      this.jobs.set(job.id, job)
      if (this.shouldSchedule(job)) this.schedule(job)
    }
    log.info({ scheduled: this.crons.size, tz: config.CRON_TZ }, 'scheduler iniciado')
  }

  /**
   * `enabled` (el toggle del usuario) Y el filtro de modo (autonomy-family-
   * mode PRP 06) deben coincidir para que un job corra. `job.mode` ausente
   * ⇒ corre en todos los modos — la regla de carry-over, satisfecha por
   * omisión para los 5 crons de hoy, que no traen este campo.
   */
  private shouldSchedule(job: CronJobConfig): boolean {
    return job.enabled && matchesAutonomyMode(job.mode, registry.getActiveAutonomyMode())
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
      // Un job saltado por modo nunca tiene instancia de croner (next ya es
      // null), pero sin este check mostraría status 'active' con next_run
      // null — inconsistente. Tratado igual que 'paused' visualmente: no es
      // el toggle del usuario, pero tampoco está corriendo ahora mismo, y
      // cronState.paused en sí NUNCA se toca por esto (la pausa del usuario
      // sobrevive intacta al flip, como pide la aceptación de PRP 06).
      const modeSkipped = !matchesAutonomyMode(job.mode, registry.getActiveAutonomyMode())
      tasks.push({
        id: job.id,
        label: job.label,
        schedule: job.schedule,
        next_run: st.paused ? null : next ? next.toISOString() : null,
        last_run: st.lastRun,
        last_result: st.lastResult,
        status: isRunning(job.id) ? 'running' : (st.paused || modeSkipped) ? 'paused' : 'active',
        prompt: job.prompt,
        telegram: telegramDestinations(job),
        agentId: job.agentId,
        mode: job.mode,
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

  private persist(): void {
    writeCronConfig([...this.jobs.values()])
  }

  /**
   * Re-evalúa shouldSchedule() sobre los jobs YA cargados en memoria —
   * arranca o para instancias de croner según haya cambiado, sin releer
   * crons.json ni tocar cronState (autonomy-family-mode PRP 06). Llamado
   * tras `registry.reload()` (POST /agents/reload) para que un flip de modo
   * tome efecto de inmediato en vez de esperar a que ALGÚN job específico
   * se cree/actualice. Deliberadamente no llama a persist() — nada del
   * job cambió, solo si corre ahora mismo.
   */
  resyncMode(): void {
    for (const job of this.jobs.values()) {
      const isScheduled = this.crons.has(job.id)
      const should = this.shouldSchedule(job)
      if (should && !isScheduled) {
        this.schedule(job)
      } else if (!should && isScheduled) {
        this.crons.get(job.id)?.stop()
        this.crons.delete(job.id)
      }
    }
  }

  /** Para+quita la instancia croner de `id` si existe, luego la re-crea si corresponde (enabled + modo). */
  private reschedule(job: CronJobConfig): void {
    this.crons.get(job.id)?.stop()
    this.crons.delete(job.id)
    if (this.shouldSchedule(job)) this.schedule(job)
  }

  /** POST /schedule — crea un job nuevo. Id duplicado o schedule/campos inválidos ⇒ error, nada se persiste. */
  create(input: unknown): MutationResult {
    const parsed = cronJobSchema.safeParse(input)
    if (!parsed.success) {
      return { ok: false, status: 400, error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') }
    }
    const job = parsed.data
    if (this.jobs.has(job.id)) {
      return { ok: false, status: 409, error: `job ya existe: ${job.id}` }
    }
    try {
      assertValidSchedule(job.schedule, config.CRON_TZ)
    } catch (err) {
      return { ok: false, status: 400, error: `schedule inválido: ${err instanceof Error ? err.message : String(err)}` }
    }
    this.jobs.set(job.id, job)
    this.persist()
    if (this.shouldSchedule(job)) this.schedule(job)
    log.info({ id: job.id }, 'cron job creado')
    return { ok: true }
  }

  /**
   * PUT /schedule/:id — patch parcial sobre un job existente. El id es inmutable:
   * un body con `id` distinto al de la URL se rechaza. Válida el resultado
   * fusionado contra el schema completo antes de aceptar nada.
   */
  update(id: string, patch: Record<string, unknown>): MutationResult {
    const existing = this.jobs.get(id)
    if (!existing) return { ok: false, status: 404, error: `job no encontrado: ${id}` }
    if ('id' in patch && patch.id !== id) {
      return { ok: false, status: 400, error: 'no se puede cambiar el id de un job' }
    }
    const merged = { ...existing, ...patch, id }
    const parsed = cronJobSchema.safeParse(merged)
    if (!parsed.success) {
      return { ok: false, status: 400, error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') }
    }
    const job = parsed.data
    try {
      assertValidSchedule(job.schedule, config.CRON_TZ)
    } catch (err) {
      return { ok: false, status: 400, error: `schedule inválido: ${err instanceof Error ? err.message : String(err)}` }
    }
    this.jobs.set(id, job)
    this.persist()
    this.reschedule(job)
    log.info({ id }, 'cron job actualizado')
    return { ok: true }
  }

  /** DELETE /schedule/:id — para la instancia, la borra del mapa y de crons.json. No toca historial. */
  remove(id: string): MutationResult {
    if (!this.jobs.has(id)) return { ok: false, status: 404, error: `job no encontrado: ${id}` }
    this.crons.get(id)?.stop()
    this.crons.delete(id)
    this.jobs.delete(id)
    this.persist()
    log.info({ id }, 'cron job eliminado')
    return { ok: true }
  }
}

export const scheduler = new Scheduler()
