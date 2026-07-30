import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { resolveMemoryRoot } from './graph'

/**
 * memory-write.ts — the brain's write path (family-finance epic, PRP 04).
 *
 * Until now nothing wrote `MEMORY_ROOT`: the Neuronas room read a folder the
 * human curated by hand. This makes it read/write, which is a real change in
 * what that room *is* — so two things are deliberate:
 *
 *  1. **It writes the same layout the reader resolves.** `resolveMemoryRoot()`
 *     is the reader's own function, exported rather than reimplemented. A
 *     memory written flat into a nested installation is a file Neuronas will
 *     never render — silently, which is the worst kind of broken.
 *  2. **Agent-written memories are not disguised as curated ones.** Every file
 *     carries `metadata.source: agent` and the writer's name, so the human can
 *     always tell which notes are theirs. A brain that blurs that line stops
 *     being trustworthy as a record of what its owner actually thinks.
 *
 * Memory is BEST-EFFORT by design. `MEMORY_ROOT` unset is a 503 the caller
 * reports honestly — the ledger is the source of truth, and a statement must
 * still import cleanly on an installation with no brain configured.
 */

/** Types the Neuronas reader understands (`MEMORY_SUBDIRS` in graph.ts). */
export const MEMORY_TYPES = ['user', 'project', 'feedback', 'reference'] as const
export type MemoryType = (typeof MEMORY_TYPES)[number]

/** kebab-case slug: what `[[wiki]]` links resolve against. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export interface MemoryInput {
  name: string
  description: string
  type: MemoryType
  content: string
  /** `[[name]]` links appended to the body — the edges of the constellation. */
  links?: string[]
  /** Who wrote it. Recorded so curated and agent-written notes stay distinguishable. */
  writtenBy?: string
}

export type MemoryWriteResult =
  | { ok: true; path: string; created: boolean; indexPath: string }
  | { ok: false; status: number; error: string }

function validate(input: MemoryInput): string | null {
  if (!input.name || !SLUG.test(input.name)) {
    return `Invalid name "${input.name}". Use a kebab-case slug (letters, digits and single hyphens), e.g. "finanzas-bbva-2026-03".`
  }
  // Belt-and-braces: SLUG already excludes dots and separators, but the check
  // is cheap and the consequence of a miss is writing outside MEMORY_ROOT.
  if (input.name.includes('..') || input.name.includes('/') || input.name.includes('\\')) {
    return 'Invalid name: path separators are not allowed.'
  }
  if (!input.description?.trim()) {
    return 'A one-line description is required — it is what the graph shows and what recall matches on.'
  }
  if (!input.content?.trim()) return 'Content is required.'
  if (!MEMORY_TYPES.includes(input.type)) {
    return `Invalid type "${input.type}". Valid: ${MEMORY_TYPES.join(', ')}.`
  }
  return null
}

/** Where memories and the index live, per the layout the reader resolved. */
function layoutFor(resolved: { root: string; mode: 'nested' | 'flat' }): {
  dir: (type: MemoryType) => string
  indexFile: string
} {
  if (resolved.mode === 'nested') {
    const memoryRoot = path.join(resolved.root, '.claude', 'memory')
    return {
      dir: (type) => path.join(memoryRoot, type),
      indexFile: path.join(memoryRoot, 'MEMORY.md'),
    }
  }
  // Flat: MEMORY_ROOT *is* the memory folder; no per-type subdirectories.
  return { dir: () => resolved.root, indexFile: path.join(resolved.root, 'MEMORY.md') }
}

function renderMemory(input: MemoryInput): string {
  const links = (input.links ?? [])
    .map((l) => l.trim().replace(/^\[\[|\]\]$/g, ''))
    .filter((l) => SLUG.test(l))
  const body = input.content.trim()
  const linkLine = links.length > 0 ? `\n\nRelacionado: ${links.map((l) => `[[${l}]]`).join(' ')}\n` : '\n'
  return (
    `---\n` +
    `name: ${input.name}\n` +
    `description: ${input.description.trim().replace(/\n/g, ' ')}\n` +
    `metadata:\n` +
    `  type: ${input.type}\n` +
    `  source: agent\n` +
    (input.writtenBy ? `  written_by: ${input.writtenBy}\n` : '') +
    `  updated_at: ${new Date().toISOString()}\n` +
    `---\n\n` +
    body +
    linkLine
  )
}

/**
 * Adds or replaces this memory's one-line pointer in MEMORY.md, the index the
 * reader loads. Rewriting the whole file would clobber a human's hand-written
 * index, so only the matching line is touched.
 */
async function upsertIndexLine(indexFile: string, input: MemoryInput, relPath: string): Promise<void> {
  const title = input.name
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
  const hook = input.description.trim().replace(/\n/g, ' ')
  const line = `- [${title}](${relPath}) — ${hook}`

  let existing = ''
  try {
    existing = await readFile(indexFile, 'utf8')
  } catch {
    // No index yet: a brand-new memory folder. Create it with a header that
    // says what it is, rather than a bare list.
    existing = '# MEMORY\n\nÍndice de memorias. Una línea por memoria.\n'
  }

  const lines = existing.split('\n')
  const pointsHere = new RegExp(`\\]\\(${relPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)`)
  const at = lines.findIndex((l) => pointsHere.test(l))
  if (at >= 0) lines[at] = line
  else {
    while (lines.length > 0 && lines[lines.length - 1].trim() === '') lines.pop()
    lines.push(line)
  }
  await writeFile(indexFile, lines.join('\n').trimEnd() + '\n', 'utf8')
}

export async function writeMemory(input: MemoryInput): Promise<MemoryWriteResult> {
  const invalid = validate(input)
  if (invalid) return { ok: false, status: 400, error: invalid }

  const resolved = resolveMemoryRoot()
  if (!resolved) {
    return {
      ok: false,
      status: 503,
      error:
        'MEMORY_ROOT is not configured, so there is nowhere to store this memory. ' +
        'The record itself is unaffected — say that memory was skipped and why, and carry on.',
    }
  }

  const { dir, indexFile } = layoutFor(resolved)
  const targetDir = dir(input.type)
  const file = path.join(targetDir, `${input.name}.md`)

  // Final guard: after all the joining, the file must still be under the root.
  const rootNorm = path.normalize(resolved.root)
  if (!path.normalize(file).startsWith(rootNorm + path.sep)) {
    return { ok: false, status: 400, error: 'Refusing to write outside MEMORY_ROOT.' }
  }

  const created = !existsSync(file)
  try {
    await mkdir(targetDir, { recursive: true })
    // Same name overwrites: statement memories are idempotent per statement, so
    // re-processing must refresh the node rather than grow a second one.
    await writeFile(file, renderMemory(input), 'utf8')
    const relPath =
      resolved.mode === 'nested' ? `${input.type}/${input.name}.md` : `${input.name}.md`
    await upsertIndexLine(indexFile, input, relPath)
  } catch (err) {
    return {
      ok: false,
      status: 500,
      error: `Could not write the memory: ${err instanceof Error ? err.message : String(err)}`,
    }
  }

  return { ok: true, path: file, created, indexPath: indexFile }
}
