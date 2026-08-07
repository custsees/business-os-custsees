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
})
