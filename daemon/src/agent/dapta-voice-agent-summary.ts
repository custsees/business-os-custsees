import type { Locale } from '../i18n.js'

/**
 * `create_voice_agent`'s own normalized-field summary for its approval
 * QuestionCard (dapta-mcp-integration PRP 04, epic decision 12). It has no
 * provider-side preview, so unlike commit tools (where Dapta's own preview
 * step already showed the diff in chat) the host confirmation is the only
 * place the human sees what's about to happen — but only these three
 * fields, never company info, instructions text, or any other raw input.
 *
 * Field-label words are kept here rather than in i18n.ts's DaemonMessages:
 * that file documents itself as deliberately not a full i18n framework for
 * general daemon copy, and this is a single tool's input-summary
 * vocabulary, not daemon-wide UI text.
 */

const PURPOSE_LABELS: Record<string, string> = {
  '101': 'Customer Service',
  '102': 'Schedule Meetings',
  '103': 'Lead Qualification',
  '104': 'Surveys',
  '105': 'Collections',
}

const FIELD_LABELS: Record<Locale, { agentName: string; purpose: string; voiceLanguage: string }> = {
  en: { agentName: 'name', purpose: 'purpose', voiceLanguage: 'language' },
  es: { agentName: 'nombre', purpose: 'propósito', voiceLanguage: 'idioma' },
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function describeCreateVoiceAgentInput(input: unknown, locale: Locale): string | null {
  if (!isRecord(input)) return null
  const labels = FIELD_LABELS[locale]
  const parts: string[] = []

  const agentName = input.agent_name
  if (typeof agentName === 'string' && agentName.trim()) parts.push(`${labels.agentName}: "${agentName.trim()}"`)

  const purposeCode = input.agent_purpose
  if (typeof purposeCode === 'string' && purposeCode.trim()) {
    parts.push(`${labels.purpose}: "${PURPOSE_LABELS[purposeCode] ?? purposeCode}"`)
  }

  const voiceLanguage = input.voice_language
  if (typeof voiceLanguage === 'string' && voiceLanguage.trim()) parts.push(`${labels.voiceLanguage}: "${voiceLanguage.trim()}"`)

  return parts.length > 0 ? parts.join(', ') : null
}

/**
 * Dispatch by bare tool name (not the qualified `mcp__<server>__<tool>` id
 * — the same summary applies regardless of which connection granted it).
 * Every direct_effect tool without a registered summarizer here falls back
 * to no summary at all (a plain confirm question) — never a generic dump of
 * raw input, which is the actual security property PRP 04 requires.
 */
const DIRECT_EFFECT_SUMMARIZERS: Record<string, (input: unknown, locale: Locale) => string | null> = {
  create_voice_agent: describeCreateVoiceAgentInput,
}

export function describeDirectEffectInput(toolName: string, input: unknown, locale: Locale): string | null {
  const summarizer = DIRECT_EFFECT_SUMMARIZERS[toolName]
  return summarizer ? summarizer(input, locale) : null
}
