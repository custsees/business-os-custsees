import type { ToolPolicy } from '@/lib/mcp-connections/types'

/**
 * Code-owned, reviewed risk classification for every tool on Dapta's live
 * MCP server (dapta-mcp-integration PRP 03). This is security configuration,
 * not catalog copy — Dapta ships zero standard read-only/destructive risk
 * annotations (epic README, "Dapta contract verified on 2026-08-13"), so the
 * six-state policy vocabulary (dapta-mcp-integration PRP 01, decision 9)
 * has to be assigned by hand against each tool's actual documented
 * behavior, not derived from its name.
 *
 * Source of truth for what "every tool" means:
 * `__fixtures__/tool-discovery-2026-08-13.json`, captured live against
 * `https://mcp.dapta.ai/mcp` on 2026-08-13 (`tools/list` answers without
 * workspace auth — see the epic README's "important connection-test
 * consequence" — so this is a genuine unauthenticated read of the real
 * server, not a guess). `policy.test.ts` asserts this manifest has exactly
 * one entry per fixture tool name, and that `unknownToolPolicy` covers
 * anything the live server adds later.
 *
 * A tool not covered here is a bug: `getDaptaToolPolicy()` throws rather
 * than silently defaulting, so a fixture update without a matching policy
 * decision fails loudly in review, not at runtime for a real workspace.
 */
export const DAPTA_TOOL_POLICY: Readonly<Record<string, ToolPolicy>> = {
  // ── Guidance (always available while any Dapta pack is enabled) ──────────
  get_guidance: 'safe_read',
  docs_search: 'safe_read',
  docs_search_code: 'safe_read',
  docs_get_page: 'safe_read',
  docs_get_section_pages: 'safe_read',
  docs_list_sections: 'safe_read',

  // ── Voice: aggregate/schema reads (no record-level or audio content) ─────
  list_agents: 'safe_read',
  get_agent: 'safe_read',
  get_agent_post_call_schema: 'safe_read',
  get_agent_call_volume_check: 'safe_read',
  get_call_analytics: 'safe_read',
  get_hourly_call_distribution: 'safe_read',
  get_weekday_call_distribution: 'safe_read',
  temporal_heatmap: 'safe_read',
  temporal_hourly_by_org: 'safe_read',
  find_input_variables: 'safe_read',
  get_feedback_summary: 'safe_read',
  get_feedback_trends: 'safe_read',
  // Sampling-based, but its own description is explicit that it returns only
  // variable names + usage counts — no per-call sample values, unlike its
  // "cousin" discover_variables_from_calls below. Kept safe_read on that
  // documented distinction; flag for re-review if the server's description
  // ever changes.
  discover_agent_qualification_schema: 'safe_read',

  // ── Voice: record-level / sample-value reads (voice-records pack) ────────
  aggregate_variable_results: 'sensitive_read',
  analyze_variable_usage: 'sensitive_read',
  discover_variables_from_calls: 'sensitive_read',
  find_qualified_leads: 'sensitive_read',
  get_comment_sentiment: 'sensitive_read',
  list_call_examples_by_category: 'sensitive_read',
  list_calls: 'sensitive_read',
  list_negative_feedback: 'sensitive_read',
  search_calls_by_phone: 'sensitive_read',

  // ── Voice: audio (call-audio pack) ────────────────────────────────────────
  list_calls_with_audio: 'sensitive_read',

  // ── Voice: write pair + direct effect ─────────────────────────────────────
  preview_update_voice_agent: 'preview',
  commit_update_voice_agent: 'commit',
  // Billable, non-idempotent, no provider-side preview (epic decision 12).
  create_voice_agent: 'direct_effect',

  // ── Text agents: overview (no conversation bodies) ────────────────────────
  list_all_text_agents: 'safe_read',
  search_text_agent: 'safe_read',
  get_text_agent_details: 'safe_read',
  top_agents_by_messages: 'safe_read',
  // Explicitly "NOT in WRITE_TOOLS frozenset" / "no state mutation customers
  // can observe" per its own description, despite the "generate" name.
  generate_text_agent_example_questions: 'safe_read',

  // ── Text agents: conversation content (sensitive) ─────────────────────────
  // Returns per-conversation last_message_* previews alongside metadata —
  // treated as conversation content, not overview metadata, per the pack
  // split's own "excludes conversation bodies" line.
  get_text_agent_conversations: 'sensitive_read',

  // ── Text agents: write pairs ───────────────────────────────────────────────
  preview_create_text_agent: 'preview',
  commit_create_text_agent: 'commit',
  preview_update_text_agent: 'preview',
  commit_update_text_agent: 'commit',

  // ── WhatsApp line inventory (sensitive: phone numbers) ─────────────────────
  get_workspace_whatsapp_lines: 'sensitive_read',

  // ── Flows: overview (structure/stats, no secrets) ──────────────────────────
  get_workspace_flows: 'safe_read',
  get_flow_execution_stats: 'safe_read',
  get_flow_versions: 'safe_read',
  get_flow_input_schema: 'safe_read',
  search_flow_templates: 'safe_read',
  get_flow_template_by_id: 'safe_read',
  get_node_template_by_id: 'safe_read',
  search_node_templates: 'safe_read',
  validate_flow_structure: 'safe_read',

  // ── Flows: detailed definitions / integrations (can carry live secrets in
  // node bodies — get_flow_details' own description forbids ever echoing
  // them). Epic decision + PRP 03's own invariant classify this "at least
  // sensitive_read", not restricted: the secret-hygiene rule lives in the
  // tool's own contract and is enforced by the calling agent's system
  // prompt, not by withholding the tool from every workspace. ──────────────
  get_flow_details: 'sensitive_read',
  get_workspace_integrations: 'sensitive_read',

  // Hard-restricted: response embeds a per-flow API key in the clear
  // (epic decision 13, PRP 03's required invariant). Never mounted.
  get_flow_webhook_url: 'restricted',

  // ── Flows: write pairs ──────────────────────────────────────────────────
  preview_create_flow: 'preview',
  commit_create_flow: 'commit',
  preview_create_flow_folder: 'preview',
  commit_create_flow_folder: 'commit',
  preview_update_flow: 'preview',
  commit_update_flow: 'commit',
  preview_execute_flow: 'preview',
  commit_execute_flow: 'commit',

  // ── Meetings (sensitive: transcripts, calendars, org meeting content) ────
  get_current_workspace_meetings: 'sensitive_read',
  get_organization_meetings: 'sensitive_read',
  get_organization_calendars: 'sensitive_read',
  get_scheduled_bots: 'sensitive_read',
  get_meeting_by_bot_id: 'sensitive_read',
  get_meeting_statistics: 'sensitive_read',
  search_meetings_by_title: 'sensitive_read',

  // ── Billing / account (sensitive) ─────────────────────────────────────────
  get_my_balance: 'sensitive_read',
  get_my_usage: 'sensitive_read',
  get_my_subscription: 'sensitive_read',

  // ── Research (safe reads, but off by default — a second research path
  // alongside Business OS's own is a deliberate opt-in, not a default) ─────
  web_search: 'safe_read',
  web_extract: 'safe_read',
  generate_research_document: 'safe_read',

  // ── Workspace/company profile — safe, but not part of any curated
  // default pack; reachable only from the Advanced tool list. ──────────────
  get_workspace_company_context: 'safe_read',
} as const

/** Anything the live server exposes that this manifest has not reviewed. Never selectable, never mounted — matches `activate_mcp_connection`'s own server-side enforcement (PRP 01). */
export const UNKNOWN_DAPTA_TOOL_POLICY: ToolPolicy = 'restricted'

export function getDaptaToolPolicy(toolName: string): ToolPolicy {
  return DAPTA_TOOL_POLICY[toolName] ?? UNKNOWN_DAPTA_TOOL_POLICY
}

/** Every `preview_*` tool must have a matching `commit_*` counterpart with the same suffix, and vice versa — both directions checked by policy.test.ts. */
export function daptaPreviewCommitPairs(): Array<{ preview: string; commit: string }> {
  const pairs: Array<{ preview: string; commit: string }> = []
  for (const name of Object.keys(DAPTA_TOOL_POLICY)) {
    if (!name.startsWith('preview_')) continue
    const suffix = name.slice('preview_'.length)
    const commitName = `commit_${suffix}`
    if (commitName in DAPTA_TOOL_POLICY) pairs.push({ preview: name, commit: commitName })
  }
  return pairs
}
