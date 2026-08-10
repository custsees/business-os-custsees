import type { AutonomyLinkedKind } from '../hooks/useAutonomyState'

/** Evidence selection must never imply a job-status transition. */
export function linkOnlyPatch(link: { kind: AutonomyLinkedKind; ref: string; label: string }) {
  return { link }
}
