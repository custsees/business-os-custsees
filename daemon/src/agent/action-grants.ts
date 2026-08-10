/** Pure Action-grant resolution, kept independent from daemon configuration. */
export function resolveEffectiveCustomActionIds(
  grants: { directCustomActionIds: readonly string[]; resolvedSkillToolIds: readonly string[] },
  knownActionIds: ReadonlySet<string>,
): string[] {
  return [...new Set([
    ...grants.directCustomActionIds.filter((id) => knownActionIds.has(id)),
    ...grants.resolvedSkillToolIds.filter((id) => knownActionIds.has(id)),
  ])]
}
