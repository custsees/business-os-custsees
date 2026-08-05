'use client'

import { createContext, useContext, type ReactNode } from 'react'
import type { AutonomyMode } from '@/lib/modules'
import { buildCatalog, type Catalog } from './index'

/**
 * Client-side catalog access (autonomy-family-mode PRP 01). The mode is
 * resolved server-side (src/app/(main)/autonomia/page.tsx already reads
 * getModuleState('autonomy')) and handed down as a prop — client components
 * cannot call getModuleState themselves (service-role only). No fallback to
 * a default catalog: a consumer outside the provider is a bug, not a case to
 * degrade silently for.
 */

const CatalogContext = createContext<Catalog | null>(null)

export function CatalogProvider({ mode, children }: { mode: AutonomyMode; children: ReactNode }) {
  return <CatalogContext.Provider value={buildCatalog(mode)}>{children}</CatalogContext.Provider>
}

export function useCatalog(): Catalog {
  const catalog = useContext(CatalogContext)
  if (!catalog) {
    throw new Error('useCatalog() must be used within a <CatalogProvider> (see src/features/autonomy/components/AutonomyPage.tsx)')
  }
  return catalog
}
