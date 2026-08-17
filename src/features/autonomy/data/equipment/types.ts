import type { DaptaPackId } from '@/lib/mcp-connections/providers/dapta/packs'

/**
 * Equipment mapping types (dapta-mcp-integration PRP 06). A small,
 * code-owned table from catalog blueprint/job ids to the Dapta capability
 * packs that Blueprint actually needs — deliberately NOT a field on the
 * ~600KB catalog JSON or its bilingual copy files (PRP 06's own "Equipment
 * mapping, separate from catalog prose"). No framework imports here, same
 * "safe to import from the app, the validator script, or a future daemon
 * tool alike" rule ../index.ts documents for the catalog layer itself — the
 * only cross-feature import is DaptaPackId, itself a plain string union with
 * no server-only marker.
 */
export interface BlueprintMcpRequirement {
  blueprintId: string
  provider: 'dapta'
  requiredPackIds: readonly DaptaPackId[]
  optionalPackIds?: readonly DaptaPackId[]
  /** jobId -> suggested tool names (bare, unqualified) for that job's LinkPicker suggestions. */
  suggestedJobToolEvidence?: Readonly<Record<string, readonly string[]>>
}
