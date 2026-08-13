/** Pure MCP connection-grant resolution, kept independent from daemon configuration — mirrors action-grants.ts. */
export function resolveEffectiveMcpConnectionIds(
  grants: { directMcpConnectionIds: readonly string[]; resolvedSkillConnectionIds: readonly string[] },
  knownConnectionSlugs: ReadonlySet<string>,
): string[] {
  return [...new Set([
    ...grants.directMcpConnectionIds.filter((id) => knownConnectionSlugs.has(id)),
    ...grants.resolvedSkillConnectionIds.filter((id) => knownConnectionSlugs.has(id)),
  ])]
}
