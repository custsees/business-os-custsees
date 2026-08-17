/**
 * Browser-safe re-export of PRP 01's Composio view types — this feature adds
 * nothing secret-bearing on top. See src/lib/composio/types.ts's own header
 * for why: the encrypted session URL/headers are never representable here.
 */
export type {
  ComposioCatalogResponse,
  ComposioConnectionState,
  PublicToolkit,
  PublicToolkitConnection,
  PublicToolkitTool,
  SafeComposioConnection,
} from '@/lib/composio/types'

/**
 * Browser-safe shapes for Dapta's configuration modal (PRP 03) — the JSON
 * body of GET /api/mcp/providers/dapta/tools. `ToolPolicy`/`DaptaPackId` are
 * plain string-union types (no runtime import — erased at compile time), so
 * pulling them in directly is exactly as safe as re-declaring them; the
 * object shapes below ARE re-declared, since the server-side
 * `DaptaDiscoveredTool`/`DaptaPack` interfaces they mirror live in
 * src/lib/mcp-connections/, whose runtime code this feature never imports.
 */
import type { ToolPolicy } from '@/lib/mcp-connections/types'
import type { DaptaPackId } from '@/lib/mcp-connections/providers/dapta/packs'

export type { ToolPolicy, SafeMcpConnection } from '@/lib/mcp-connections/types'
export type { DaptaPackId } from '@/lib/mcp-connections/providers/dapta/packs'

export interface DaptaDiscoveredToolView {
  name: string
  title: string
  description: string
  inputSchemaHash: string
  policy: ToolPolicy
  packId: DaptaPackId | null
}

export interface DaptaPackView {
  id: DaptaPackId
  tools: string[]
  defaultOn: boolean
  sensitive: boolean
}
