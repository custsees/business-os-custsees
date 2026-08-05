'use client'

import type { AutonomyMode } from '@/lib/modules'
import { CatalogProvider } from '../data/CatalogProvider'
import { AutonomyShell } from './AutonomyShell'

/** Client entry mounted by the server route — kept out of the server
 * component per this repo's convention (pages under src/app/(main) are thin
 * server wrappers; useTranslations lives client-side, same shape as
 * FinancesPage).
 *
 * Both catalogs are fully built (autonomy-family-mode epic) — CatalogProvider
 * picks the right one from `mode` and every useCatalog() consumer under
 * AutonomyShell renders against it, business or family alike. */
export function AutonomyPage({ mode }: { mode: AutonomyMode }) {
  return (
    <CatalogProvider mode={mode}>
      <AutonomyShell />
    </CatalogProvider>
  )
}
