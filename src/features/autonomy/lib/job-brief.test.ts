import { describe, it, expect } from 'vitest'
import { buildCatalog } from '../data'
import { buildJobBrief } from './job-brief'

const catalog = buildCatalog('business')

describe('buildJobBrief', () => {
  for (const locale of ['es', 'en'] as const) {
    it(`renders every section for a fully-populated staged job (${locale})`, () => {
      const job = catalog
        .getJobs(locale, { presentation: 'staged' })
        .find((j) => j.replaces && j.how_to_run && j.tools.length > 0 && j.blueprint_name)
      expect(job).toBeDefined()
      const brief = buildJobBrief(job!, locale)

      expect(brief).toContain(job!.name)
      expect(brief).toContain(job!.what_it_does)
      expect(brief).toContain(job!.replaces)
      expect(brief).toContain(job!.ladder.autonomous)
      expect(brief).toContain(job!.how_to_run)
      expect(brief).toContain(job!.blueprint_name!)
      for (const tool of job!.tools) expect(brief).toContain(tool)
    })

    it(`omits absent optional sections rather than emitting empty headings (${locale})`, () => {
      const bare = catalog.getJobs(locale, { presentation: 'staged' })[0]
      const brief = buildJobBrief({ ...bare, replaces: '', how_to_run: '', tools: [], blueprint_name: null }, locale)
      expect(brief).not.toMatch(/##\s*\n/)
      expect(brief).not.toMatch(/\*\*[^*]+:\*\*\s*\n/)
    })

    it(`always closes with the task-filing instruction naming the project (${locale})`, () => {
      const job = catalog.getJobs(locale, { presentation: 'staged' })[0]
      const brief = buildJobBrief(job, locale)
      expect(brief).toContain('create_task')
      expect(brief.trimEnd().endsWith('.')).toBe(true)
      // the project name appears both as the filing target and in the instruction
      expect(brief.split(job.name).length - 1).toBeGreaterThanOrEqual(3)
    })
  }

  it('produces different prose per locale for the same job', () => {
    const es = catalog.getJobs('es')[0]
    const en = catalog.getJob(es.id, 'en')!
    expect(buildJobBrief(es, 'es')).not.toEqual(buildJobBrief(en, 'en'))
  })

  it('instructs the agent to stamp each task, with the SAME marker in both locales', () => {
    // The marker is machine-readable, not display copy — a future feature
    // keying on it must not have to match two spellings
    // (autonomy-task-loop-closure PRP 01).
    const job = catalog.getJobs('en', { presentation: 'staged' })[0]
    const jobEs = catalog.getJob(job.id, 'es')!
    expect(buildJobBrief(job, 'en')).toContain(`Autonomy job: ${job.name}`)
    expect(buildJobBrief(jobEs, 'es')).toContain(`Autonomy job: ${jobEs.name}`)
  })

  it('instructs the agent to check for create_skill, create_cron, and call link_job in both locales', () => {
    for (const locale of ['es', 'en'] as const) {
      const job = catalog.getJobs(locale, { presentation: 'staged' })[0]
      const brief = buildJobBrief(job, locale)
      expect(brief).toContain('create_skill')
      expect(brief).toContain('create_cron')
      expect(brief).toContain('link_job')
    }
  })

  it('gives bilingual, secret-safe guidance for existing capability, a missing Connection, and genuine custom code', () => {
    for (const locale of ['es', 'en'] as const) {
      const job = catalog.getJobs(locale, { presentation: 'staged' })[0]
      const brief = buildJobBrief(job, locale)
      expect(brief).toContain('Capabilities')
      expect(brief).toContain('Integrations')
      expect(brief).toMatch(/Connection|Conexión/)
      expect(brief).toMatch(/resume|resumir/i)
      expect(brief).toMatch(/do not .*address|no .*direcci/i)
      expect(brief).toMatch(/active Connected Action|Accion conectada activa/)
      expect(brief).toMatch(/custom application code|codigo de aplicacion personalizado/)
      expect(brief).toContain(`/capabilities?tab=integrations&job=${encodeURIComponent(job.id)}&return=/autonomia`)
    }
  })
})

describe('buildJobBrief — re-brief guard', () => {
  const job = catalog.getJobs('en', { presentation: 'staged' })[0]
  const jobEs = catalog.getJob(job.id, 'es')!

  it('omits the warning entirely on a first build (no existing work)', () => {
    expect(buildJobBrief(job, 'en')).not.toMatch(/IMPORTANT/)
    expect(buildJobBrief(job, 'en', { open: 0, total: 0 })).not.toMatch(/IMPORTANT/)
    expect(buildJobBrief(jobEs, 'es', { open: 0, total: 0 })).not.toMatch(/IMPORTANTE/)
  })

  it('warns about open tasks and names both counts', () => {
    const brief = buildJobBrief(job, 'en', { open: 6, total: 8 })
    expect(brief).toMatch(/IMPORTANT/)
    expect(brief).toContain('6 open tasks')
    expect(brief).toContain('8 total')
    expect(brief).toContain('query_tasks')
    expect(brief).toMatch(/do not re-create/i)
  })

  it('distinguishes an all-finished project from a never-built one', () => {
    const finished = buildJobBrief(job, 'en', { open: 0, total: 5 })
    expect(finished).toMatch(/IMPORTANT/)
    expect(finished).toContain('all completed')
    expect(finished).toMatch(/next phase/i)
    // and it must NOT read like there is still open work
    expect(finished).not.toContain('open task')
  })

  it('uses singular wording for a single task, in both locales', () => {
    expect(buildJobBrief(job, 'en', { open: 1, total: 1 })).toContain('1 open task (1 total)')
    expect(buildJobBrief(jobEs, 'es', { open: 1, total: 1 })).toContain('1 tarea abierta')
    expect(buildJobBrief(job, 'en', { open: 0, total: 1 })).toContain('1 task, all completed')
  })

  it('localizes the warning rather than leaking English into the Spanish brief', () => {
    const brief = buildJobBrief(jobEs, 'es', { open: 3, total: 3 })
    expect(brief).toMatch(/IMPORTANTE/)
    expect(brief).toContain('3 tareas abiertas')
    expect(brief).not.toMatch(/Review them with/)
  })

  it('still closes with the original filing instruction before the warning', () => {
    const brief = buildJobBrief(job, 'en', { open: 2, total: 2 })
    expect(brief.indexOf('create_task')).toBeLessThan(brief.indexOf('IMPORTANT'))
  })
})
