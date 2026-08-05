'use client'

import type { AutonomyMode } from '@/lib/modules'
import { CatalogProvider } from '../data/CatalogProvider'
import { AutonomyShell } from './AutonomyShell'
import { ReservedModeNotice } from './ReservedModeNotice'

/** Client entry mounted by the server route — branches on the module's
 * mode, kept out of the server component per this repo's convention (pages
 * under src/app/(main) are thin server wrappers; useTranslations lives
 * client-side, same shape as FinancesPage).
 *
 * CatalogProvider wraps AutonomyShell regardless of mode (autonomy-family-
 * mode PRP 01) so every consumer of useCatalog() has a provider ancestor
 * from this PRP onward, not just once family content ships. ReservedModeNotice
 * still gates family mode until PRP 07 deletes it — the provider being
 * mounted for family here is inert until then. */
export function AutonomyPage({ mode }: { mode: AutonomyMode }) {
  return (
    <CatalogProvider mode={mode}>
      {mode === 'family' ? <ReservedModeNotice /> : <AutonomyShell />}
    </CatalogProvider>
  )
}
