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

export type GlossaryCategory = 'models' | 'tools' | 'platforms' | 'jargon'

export type GlossaryTermId =
  // Models and providers (9)
  | 'llm' | 'provider' | 'model' | 'claude' | 'gpt-chatgpt' | 'gemini'
  | 'opus-sonnet' | 'other-models' | 'ai'
  // Tools (10 — Notion, "Work mode", Agent email excluded: business-os
  // doesn't use them. See the epic README's "Fixed decisions".)
  | 'claude-code' | 'codex' | 'terminal' | 'github' | 'mcp' | 'skills'
  | 'harness-tool' | 'web-search' | 'image-generator' | 'bot'
  // Platforms and infrastructure (17 — Vercel, QR, WhatsApp Business,
  // WhatsApp Business API excluded for the same reason.)
  | 'web' | 'database' | 'api' | 'repository' | 'deploy' | 'domain'
  | 'hosting' | 'server' | 'cloud' | 'url' | 'link' | 'browser'
  | 'desktop-app' | 'folder-directory' | 'backup' | 'web-form'
  | 'dashboard-panel'
  // Method jargon (15 — none excluded)
  | 'prompt' | 'context-window' | 'tokens' | 'memory' | 'hallucination'
  | 'iteration' | 'agent' | 'automation-workflow' | 'interview-technique'
  | 'chat' | 'session' | 'streaming' | 'template' | 'free-account'
  | 'subscription'

export interface GlossaryTermDef {
  id: GlossaryTermId
  category: GlossaryCategory
}

/** Order within each category preserves the owner's source order. */
export const GLOSSARY_TERMS: readonly GlossaryTermDef[] = [
  // Models and providers
  { id: 'llm', category: 'models' },
  { id: 'provider', category: 'models' },
  { id: 'model', category: 'models' },
  { id: 'claude', category: 'models' },
  { id: 'gpt-chatgpt', category: 'models' },
  { id: 'gemini', category: 'models' },
  { id: 'opus-sonnet', category: 'models' },
  { id: 'other-models', category: 'models' },
  { id: 'ai', category: 'models' },
  // Tools
  { id: 'claude-code', category: 'tools' },
  { id: 'codex', category: 'tools' },
  { id: 'terminal', category: 'tools' },
  { id: 'github', category: 'tools' },
  { id: 'mcp', category: 'tools' },
  { id: 'skills', category: 'tools' },
  { id: 'harness-tool', category: 'tools' },
  { id: 'web-search', category: 'tools' },
  { id: 'image-generator', category: 'tools' },
  { id: 'bot', category: 'tools' },
  // Platforms and infrastructure
  { id: 'web', category: 'platforms' },
  { id: 'database', category: 'platforms' },
  { id: 'api', category: 'platforms' },
  { id: 'repository', category: 'platforms' },
  { id: 'deploy', category: 'platforms' },
  { id: 'domain', category: 'platforms' },
  { id: 'hosting', category: 'platforms' },
  { id: 'server', category: 'platforms' },
  { id: 'cloud', category: 'platforms' },
  { id: 'url', category: 'platforms' },
  { id: 'link', category: 'platforms' },
  { id: 'browser', category: 'platforms' },
  { id: 'desktop-app', category: 'platforms' },
  { id: 'folder-directory', category: 'platforms' },
  { id: 'backup', category: 'platforms' },
  { id: 'web-form', category: 'platforms' },
  { id: 'dashboard-panel', category: 'platforms' },
  // Method jargon
  { id: 'prompt', category: 'jargon' },
  { id: 'context-window', category: 'jargon' },
  { id: 'tokens', category: 'jargon' },
  { id: 'memory', category: 'jargon' },
  { id: 'hallucination', category: 'jargon' },
  { id: 'iteration', category: 'jargon' },
  { id: 'agent', category: 'jargon' },
  { id: 'automation-workflow', category: 'jargon' },
  { id: 'interview-technique', category: 'jargon' },
  { id: 'chat', category: 'jargon' },
  { id: 'session', category: 'jargon' },
  { id: 'streaming', category: 'jargon' },
  { id: 'template', category: 'jargon' },
  { id: 'free-account', category: 'jargon' },
  { id: 'subscription', category: 'jargon' },
]
