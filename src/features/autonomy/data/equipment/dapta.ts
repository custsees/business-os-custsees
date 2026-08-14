import type { BlueprintMcpRequirement } from './types'

/**
 * Dapta equipment mapping (dapta-mcp-integration PRP 06) — which catalog
 * Blueprints benefit from which Dapta capability packs. Pack ids are
 * validated against `DAPTA_PACKS` and blueprint/job ids against the real
 * business catalog by `dapta.test.ts`; tool names in
 * `suggestedJobToolEvidence` are validated against `DAPTA_TOOL_POLICY`.
 *
 * Business catalog only (PRP 06's own instruction): family mode has no
 * validated Dapta use case yet, and inventing one here would make the
 * Autonomy board less honest than showing no mapping at all. Adding a family
 * mapping later needs no schema change — just entries in this array.
 */
export const DAPTA_BLUEPRINT_EQUIPMENT: readonly BlueprintMcpRequirement[] = [
  {
    blueprintId: 'support-answerer',
    provider: 'dapta',
    requiredPackIds: ['text-overview'],
    optionalPackIds: ['text-management'],
    suggestedJobToolEvidence: {
      'customer--faq-self-serve': ['list_all_text_agents', 'get_text_agent_details', 'generate_text_agent_example_questions'],
    },
  },
  {
    blueprintId: 'customer-success-manager',
    provider: 'dapta',
    requiredPackIds: ['text-overview'],
    optionalPackIds: ['conversation-content'],
    suggestedJobToolEvidence: {
      'customer--onboarding-journeys': ['top_agents_by_messages'],
      'customer--qbr-prep': ['get_text_agent_conversations'],
      'customer--health-scoring': ['get_feedback_trends'],
      'customer--churn-prediction': ['get_feedback_trends', 'list_negative_feedback'],
      'customer--advocacy-referrals': ['get_feedback_summary'],
      'customer--renewals-expansion': ['top_agents_by_messages'],
    },
  },
  {
    blueprintId: 'support-operations-manager',
    provider: 'dapta',
    requiredPackIds: ['text-overview', 'flow-overview'],
    optionalPackIds: ['text-management', 'flow-management'],
    suggestedJobToolEvidence: {
      'customer--macro-authoring': ['get_flow_template_by_id', 'search_flow_templates'],
      'customer--ticket-triage': ['get_text_agent_conversations'],
      'customer--escalations': ['list_negative_feedback', 'get_comment_sentiment'],
    },
  },
  {
    blueprintId: 'campaign-operations-manager',
    provider: 'dapta',
    requiredPackIds: ['flow-overview'],
    optionalPackIds: ['flow-management'],
    suggestedJobToolEvidence: {
      'sales--campaign-orchestration': ['get_workspace_flows', 'get_flow_execution_stats'],
      'sales--campaign-launch': ['get_flow_execution_stats'],
      'sales--send-optimization': ['get_flow_execution_stats'],
    },
  },
  {
    blueprintId: 'follow-up-coordinator',
    provider: 'dapta',
    requiredPackIds: ['flow-overview'],
    optionalPackIds: ['meetings'],
    suggestedJobToolEvidence: {
      'operations--meeting-follow-ups': ['get_scheduled_bots', 'get_meeting_by_bot_id'],
    },
  },
  {
    blueprintId: 'meeting-intelligence-engineer',
    provider: 'dapta',
    requiredPackIds: ['meetings'],
    suggestedJobToolEvidence: {
      'deals--call-capture': ['get_scheduled_bots', 'get_meeting_by_bot_id'],
      'operations--transcript-processing': ['get_meeting_statistics', 'search_meetings_by_title'],
    },
  },
  {
    blueprintId: 'deal-debrief-analyst',
    provider: 'dapta',
    requiredPackIds: ['meetings', 'voice-overview'],
    suggestedJobToolEvidence: {
      'deals--post-call-debrief': ['get_meeting_by_bot_id', 'get_call_analytics'],
      'deals--follow-up-drafting': ['get_meeting_statistics'],
      'deals--objection-library': ['get_feedback_summary', 'list_negative_feedback'],
    },
  },
  {
    blueprintId: 'call-prep-researcher',
    provider: 'dapta',
    requiredPackIds: ['meetings', 'voice-overview'],
    optionalPackIds: ['research'],
    suggestedJobToolEvidence: {
      'deals--pre-call-briefing': ['get_current_workspace_meetings', 'search_meetings_by_title', 'get_call_analytics'],
    },
  },
  {
    blueprintId: 'meeting-booking-coordinator',
    provider: 'dapta',
    requiredPackIds: ['voice-overview', 'flow-overview'],
    optionalPackIds: ['flow-management'],
    suggestedJobToolEvidence: {
      'deals--meeting-booking': ['get_scheduled_bots', 'get_organization_calendars', 'get_workspace_flows'],
    },
  },
  {
    blueprintId: 'outbound-scriptwriter',
    provider: 'dapta',
    requiredPackIds: ['voice-overview'],
    suggestedJobToolEvidence: {
      'sales--cold-call-scripting': ['find_input_variables', 'get_call_analytics'],
      'sales--video-prospecting': ['get_call_analytics'],
    },
  },
  {
    blueprintId: 'lead-scoring-analyst',
    provider: 'dapta',
    requiredPackIds: ['voice-overview'],
    suggestedJobToolEvidence: {
      'sales--fit-scoring': ['find_qualified_leads', 'discover_agent_qualification_schema'],
      'sales--lookalike-modeling': ['find_qualified_leads'],
    },
  },
  {
    blueprintId: 'company-knowledge-base',
    provider: 'dapta',
    requiredPackIds: ['guidance', 'text-overview'],
    suggestedJobToolEvidence: {
      'operations--context-maintenance': ['get_guidance', 'docs_search'],
    },
  },
] as const

const BY_BLUEPRINT_ID = new Map(DAPTA_BLUEPRINT_EQUIPMENT.map((entry) => [entry.blueprintId, entry]))

export function getDaptaEquipmentForBlueprint(blueprintId: string): BlueprintMcpRequirement | undefined {
  return BY_BLUEPRINT_ID.get(blueprintId)
}

/** Reverse lookup for LinkPicker's per-job suggestion boost — most jobs live under exactly one blueprint, so this is a small linear scan, not a second index. */
export function getDaptaSuggestedToolsForJob(jobId: string): readonly string[] {
  for (const entry of DAPTA_BLUEPRINT_EQUIPMENT) {
    const tools = entry.suggestedJobToolEvidence?.[jobId]
    if (tools) return tools
  }
  return []
}
