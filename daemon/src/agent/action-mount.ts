import type { PublicCustomAction } from './custom-actions-config.js'

/**
 * Connected Actions are mounted only for a trusted app or scheduler turn.
 * Ephemeral synthesis/recall has no actor/source execution context, so it
 * must receive an empty catalog even if its selected Agent has grants.
 */
export function actionDefinitionsForTurn(
  actionContext: unknown | undefined,
  effectiveActionIds: readonly string[],
  catalog: ReadonlyMap<string, PublicCustomAction>,
): PublicCustomAction[] {
  if (!actionContext) return []
  return effectiveActionIds
    .map((id) => catalog.get(id))
    .filter((action): action is PublicCustomAction => Boolean(action))
}
