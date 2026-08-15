/**
 * The Glossary tab's data (guide-glossary epic, PRP 02+). Same split as
 * `./concepts.ts`: ids and structure live here, every human-readable
 * string lives in i18n (`guide.glossary.*`).
 *
 * This is a DIFFERENT vocabulary from `concepts.ts` on purpose — Glossary
 * teaches general AI/agent-industry terms (LLM, MCP, Claude vs. GPT), while
 * `concepts.ts` teaches business-os's own product nouns (department, job,
 * blueprint, ...). A few ids below name the same underlying idea as a
 * Concepts node (e.g. `agent`) — that's intentional, not a collision: two
 * different TS unions, two different i18n branches, two different
 * questions being answered. See the epic README's "Known hazards".
 */

export type GlossaryCoreIdeaId =
  | 'ai-vs-agent'
  | 'brain'
  | 'harness'
  | 'plugs'
  | 'recipes'
  | 'request'
  | 'memory'
  | 'publishing'
  | 'always-on'
  | 'supervising'

/** Order matters — each idea is written to build on the previous one. */
export const GLOSSARY_CORE_IDEAS: readonly GlossaryCoreIdeaId[] = [
  'ai-vs-agent',
  'brain',
  'harness',
  'plugs',
  'recipes',
  'request',
  'memory',
  'publishing',
  'always-on',
  'supervising',
]
