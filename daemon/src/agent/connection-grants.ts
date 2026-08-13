/** Pure Composio connection-grant resolution, kept independent from daemon configuration — mirrors action-grants.ts. */
export function resolveEffectiveComposioConnectionIds(
  grants: { directComposioConnectionIds: readonly string[]; resolvedSkillConnectionIds: readonly string[] },
  knownConnectionSlugs: ReadonlySet<string>,
): string[] {
  return [...new Set([
    ...grants.directComposioConnectionIds.filter((id) => knownConnectionSlugs.has(id)),
    ...grants.resolvedSkillConnectionIds.filter((id) => knownConnectionSlugs.has(id)),
  ])]
}
