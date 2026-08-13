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
