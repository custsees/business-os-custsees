import { DAPTA_TOOL_POLICY } from './policy'

/**
 * Curated capability-pack presets over Dapta's 77-tool server
 * (dapta-mcp-integration PRP 03). Packs are UI/product sugar only — saving a
 * configuration always persists the flattened `allowed_tools` list plus the
 * complete server-computed policy map (PRP 01's `activate_mcp_connection`),
 * so deleting or narrowing a pack definition later never silently widens an
 * already-active connection. `packs.test.ts` proves closure: no duplicate
 * ids, every referenced tool exists in the discovery fixture and has a
 * policy, every commit has its preview counterpart in the same pack, and no
 * `restricted` tool appears anywhere here.
 */
export type DaptaPackId =
  | 'guidance'
  | 'voice-overview'
  | 'voice-records'
  | 'voice-management'
  | 'text-overview'
  | 'text-management'
  | 'flow-overview'
  | 'flow-management'
  | 'conversation-content'
  | 'whatsapp-lines'
  | 'flow-content'
  | 'call-audio'
  | 'meetings'
  | 'billing'
  | 'research'

export interface DaptaPack {
  id: DaptaPackId
  tools: readonly string[]
  /** On by default for a never-configured connection (epic decision 10: guidance + non-sensitive workspace reads only). */
  defaultOn: boolean
  /** Contains at least one sensitive_read/preview/commit/direct_effect tool — surfaced in the UI as a distinct visual tier from a plain safe-read pack. */
  sensitive: boolean
}

export const GUIDANCE_PACK_ID: DaptaPackId = 'guidance'

export const DAPTA_PACKS: readonly DaptaPack[] = [
  {
    id: 'guidance',
    tools: ['get_guidance', 'docs_search', 'docs_search_code', 'docs_get_page', 'docs_get_section_pages', 'docs_list_sections'],
    defaultOn: true,
    sensitive: false,
  },
  {
    id: 'voice-overview',
    tools: [
      'list_agents', 'get_agent', 'get_agent_post_call_schema', 'get_agent_call_volume_check',
      'get_call_analytics', 'get_hourly_call_distribution', 'get_weekday_call_distribution',
      'temporal_heatmap', 'temporal_hourly_by_org', 'find_input_variables',
      'get_feedback_summary', 'get_feedback_trends', 'discover_agent_qualification_schema',
    ],
    defaultOn: true,
    sensitive: false,
  },
  {
    id: 'voice-records',
    tools: [
      'aggregate_variable_results', 'analyze_variable_usage', 'discover_variables_from_calls',
      'find_qualified_leads', 'get_comment_sentiment', 'list_call_examples_by_category',
      'list_calls', 'list_negative_feedback', 'search_calls_by_phone',
    ],
    defaultOn: false,
    sensitive: true,
  },
  {
    id: 'voice-management',
    tools: ['preview_update_voice_agent', 'commit_update_voice_agent', 'create_voice_agent'],
    defaultOn: false,
    sensitive: true,
  },
  {
    id: 'text-overview',
    tools: ['list_all_text_agents', 'search_text_agent', 'get_text_agent_details', 'top_agents_by_messages', 'generate_text_agent_example_questions'],
    defaultOn: true,
    sensitive: false,
  },
  {
    id: 'text-management',
    tools: ['preview_create_text_agent', 'commit_create_text_agent', 'preview_update_text_agent', 'commit_update_text_agent'],
    defaultOn: false,
    sensitive: true,
  },
  {
    id: 'flow-overview',
    tools: [
      'get_workspace_flows', 'get_flow_execution_stats', 'get_flow_versions', 'get_flow_input_schema',
      'search_flow_templates', 'get_flow_template_by_id', 'get_node_template_by_id',
      'search_node_templates', 'validate_flow_structure',
    ],
    defaultOn: true,
    sensitive: false,
  },
  {
    id: 'flow-management',
    tools: [
      'preview_create_flow', 'commit_create_flow', 'preview_create_flow_folder', 'commit_create_flow_folder',
      'preview_update_flow', 'commit_update_flow', 'preview_execute_flow', 'commit_execute_flow',
    ],
    defaultOn: false,
    sensitive: true,
  },
  {
    id: 'conversation-content',
    tools: ['get_text_agent_conversations'],
    defaultOn: false,
    sensitive: true,
  },
  {
    id: 'whatsapp-lines',
    tools: ['get_workspace_whatsapp_lines'],
    defaultOn: false,
    sensitive: true,
  },
  {
    id: 'flow-content',
    tools: ['get_flow_details', 'get_workspace_integrations'],
    defaultOn: false,
    sensitive: true,
  },
  {
    id: 'call-audio',
    tools: ['list_calls_with_audio'],
    defaultOn: false,
    sensitive: true,
  },
  {
    id: 'meetings',
    tools: [
      'get_current_workspace_meetings', 'get_organization_meetings', 'get_organization_calendars',
      'get_scheduled_bots', 'get_meeting_by_bot_id', 'get_meeting_statistics', 'search_meetings_by_title',
    ],
    defaultOn: false,
    sensitive: true,
  },
  {
    id: 'billing',
    tools: ['get_my_balance', 'get_my_usage', 'get_my_subscription'],
    defaultOn: false,
    sensitive: true,
  },
  {
    id: 'research',
    tools: ['web_search', 'web_extract', 'generate_research_document'],
    defaultOn: false,
    sensitive: false,
  },
] as const

export function getDaptaPack(id: DaptaPackId): DaptaPack | undefined {
  return DAPTA_PACKS.find((pack) => pack.id === id)
}

export function daptaPackForTool(toolName: string): DaptaPackId | null {
  for (const pack of DAPTA_PACKS) {
    if (pack.tools.includes(toolName)) return pack.id
  }
  return null
}

/**
 * Packs fully covered by a given `allowed_tools` selection — safe to surface
 * (pack ids only, never the underlying tool list) in Deck inventory and the
 * Blueprint Equipment section (dapta-mcp-integration PRP 06). A pack with
 * zero tools can never be "on"; partial coverage (some but not all of a
 * pack's tools selected, e.g. after a drift-driven tool removal) does not
 * count either — the Equipment section's "Configured" state means the whole
 * pack, not a remnant of it.
 */
export function daptaConfiguredPackIds(allowedTools: readonly string[]): DaptaPackId[] {
  const selected = new Set(allowedTools)
  return DAPTA_PACKS
    .filter((pack) => pack.tools.length > 0 && pack.tools.every((name) => selected.has(name)))
    .map((pack) => pack.id)
}

/**
 * Server-side default selection for a never-activated connection (epic
 * decision 10): guidance is forced on, plus every other `defaultOn` pack.
 * Never called for an already-active connection — the modal loads its real
 * `allowed_tools` in that case (mirrors ConnectAppModal/computeDefaultAllowedTools's
 * own "opening the modal never persists or grants anything" rule).
 */
export function computeDefaultDaptaAllowedTools(): string[] {
  const tools = new Set<string>()
  for (const pack of DAPTA_PACKS) {
    if (pack.defaultOn) for (const tool of pack.tools) tools.add(tool)
  }
  return Array.from(tools)
}

/**
 * Enforces the two structural rules that apply to any candidate selection,
 * regardless of source (pack toggle or an individual Advanced toggle):
 * guidance tools are added automatically whenever another Dapta tool is
 * selected (never removable while anything else remains on), and every
 * `commit_*` tool requires its `preview_*` counterpart to also be selected
 * (Dapta owns preview-token validity; Business OS just refuses to persist a
 * commit grant with no way to have produced a token — decision 14).
 */
export function normalizeDaptaSelection(selectedTools: readonly string[]): string[] {
  const selected = new Set(selectedTools)

  for (const commitName of selected) {
    if (!commitName.startsWith('commit_')) continue
    const previewName = `preview_${commitName.slice('commit_'.length)}`
    if (previewName in DAPTA_TOOL_POLICY) selected.add(previewName)
  }

  const guidancePack = getDaptaPack(GUIDANCE_PACK_ID)
  if (guidancePack && selected.size > 0) {
    for (const tool of guidancePack.tools) selected.add(tool)
  }

  return Array.from(selected)
}
