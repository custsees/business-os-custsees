import 'server-only'
import { AuthConfigTypes } from '@composio/core'
import { getComposioClient } from './client'

/**
 * Decision 10: Composio-managed OAuth, resolved once per toolkit and cached
 * by the caller (composio_connections.auth_config_id) — never re-resolved on
 * every use. Storing the id explicitly (rather than deriving it at call time)
 * is what would let a future installation override one toolkit with its own
 * custom auth config without a schema change; do not "simplify" this into an
 * inline lookup.
 */
export async function resolveAuthConfigId(toolkitSlug: string): Promise<string> {
  const composio = getComposioClient()

  const existing = await composio.authConfigs.list({ toolkit: toolkitSlug, isComposioManaged: true })
  const firstExisting = existing.items[0]
  if (firstExisting?.id) return firstExisting.id

  const created = await composio.authConfigs.create(toolkitSlug, {
    type: AuthConfigTypes.COMPOSIO_MANAGED,
  })
  return created.id
}
