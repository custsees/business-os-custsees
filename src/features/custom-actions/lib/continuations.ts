export interface ActionContinuationContext {
  actionName: string
  provider: string
  agentId: string | null
  originJobId: string | null
}

/** Plain, editable chat draft. It intentionally has no endpoint, input sample,
 * payload, template, or credential-bearing Connection value. */
export function buildActionContinuationDraft(context: ActionContinuationContext): string {
  const job = context.originJobId ? ` Continue the work for autonomy job ${context.originJobId}.` : ''
  const agent = context.agentId ? ` Use agent ${context.agentId} if it is available.` : ''
  return `Continue the reviewed ${context.actionName} Action for ${context.provider}.${job}${agent}`
}

export function actionOriginHref(originJobId: string | null): string | null {
  return originJobId ? `/autonomia?view=board&job=${encodeURIComponent(originJobId)}` : null
}
