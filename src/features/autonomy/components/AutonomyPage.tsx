'use client'

import type { AutonomyMode } from '@/lib/modules'
import { AutonomyShell } from './AutonomyShell'
import { ReservedModeNotice } from './ReservedModeNotice'

/** Client entry mounted by the server route — branches on the module's
 * mode, kept out of the server component per this repo's convention (pages
 * under src/app/(main) are thin server wrappers; useTranslations lives
 * client-side, same shape as FinancesPage). */
export function AutonomyPage({ mode }: { mode: AutonomyMode }) {
  if (mode === 'family') return <ReservedModeNotice />
  return <AutonomyShell />
}
