import { describe, it, expect } from 'vitest'
import { buildTaskPrompt, type TaskPromptInput } from './task-prompt'

const full: TaskPromptInput = {
  taskId: '4821',
  title: 'Set up lint + formatter',
  description: 'Autonomy job: Repo Scaffolding\nAdd eslint + prettier, wire a pre-commit hook.',
  projectName: 'Repo Structuring & Setup',
}

describe('buildTaskPrompt', () => {
  for (const locale of ['es', 'en'] as const) {
    it(`renders id, title, project and description (${locale})`, () => {
      const prompt = buildTaskPrompt(full, locale)
      expect(prompt).toContain('4821')
      expect(prompt).toContain('Set up lint + formatter')
      expect(prompt).toContain('Repo Structuring & Setup')
      expect(prompt).toContain('Add eslint + prettier, wire a pre-commit hook.')
    })

    it(`omits the project line when the task has no project (${locale})`, () => {
      const prompt = buildTaskPrompt({ ...full, projectName: null }, locale)
      expect(prompt).not.toContain('Repo Structuring & Setup')
      // no empty bold label left behind
      expect(prompt).not.toMatch(/\*\*[^*]+:\*\*\s*\n\s*\n/)
    })

    it(`omits the description block when there is none (${locale})`, () => {
      const prompt = buildTaskPrompt({ ...full, description: '' }, locale)
      expect(prompt).not.toContain('Add eslint')
      // project + closing ask survive; the description label does not. (The
      // closing "what I need" label is MEANT to be last — asserting "no label
      // at the end" would flag the design, not a bug.)
      expect(prompt.match(/\*\*[^*]+:\*\*/g)).toHaveLength(2)
    })

    it(`treats a whitespace-only description as absent (${locale})`, () => {
      const blank = buildTaskPrompt({ ...full, description: '   \n  ' }, locale)
      const none = buildTaskPrompt({ ...full, description: '' }, locale)
      expect(blank).toEqual(none)
    })

    it(`ends on a fresh line after the "what I need" label (${locale})`, () => {
      const prompt = buildTaskPrompt(full, locale)
      expect(prompt.endsWith('\n')).toBe(true)
      // the label is the last non-empty line — the cursor lands under it
      const lines = prompt.trimEnd().split('\n')
      expect(lines[lines.length - 1]).toMatch(/\*\*.+:\*\*/)
    })

    it(`preserves markdown and newlines in the description verbatim (${locale})`, () => {
      const md = '- one\n- two\n\n**bold** and `code`'
      const prompt = buildTaskPrompt({ ...full, description: md }, locale)
      expect(prompt).toContain(md)
    })

    it(`carries a task with neither project nor description without empty labels (${locale})`, () => {
      const prompt = buildTaskPrompt({ ...full, projectName: null, description: '' }, locale)
      expect(prompt).toContain('4821')
      expect(prompt).toContain('Set up lint + formatter')
      // exactly one bold label survives: the closing ask
      expect(prompt.match(/\*\*[^*]+:\*\*/g)).toHaveLength(1)
    })
  }

  it('produces different prose per locale for identical input', () => {
    expect(buildTaskPrompt(full, 'es')).not.toEqual(buildTaskPrompt(full, 'en'))
  })
})
