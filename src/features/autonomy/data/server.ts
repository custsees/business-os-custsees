import { getModuleState, isAutonomyMode } from '@/lib/modules'
import { buildCatalog, type Catalog } from './index'

/**
 * Server-side active catalog (autonomy-family-mode PRP 01), resolved per
 * request from the installation's autonomy mode. Mirrors CatalogProvider's
 * client-side resolution — API routes have no React context to read it from,
 * and getModuleState's own 30s cache (src/lib/modules.ts) already keeps this
 * cheap to call per-request.
 */
export async function getActiveCatalog(): Promise<Catalog> {
  const { mode } = await getModuleState('autonomy')
  return buildCatalog(isAutonomyMode(mode) ? mode : 'business')
}
