import { MissionControlShell } from '@/features/mission-control'

// Mission Control (mission-control epic) — a personal-workday dashboard over
// fixture data. Role gate lives centrally in RouteGuard (src/lib/permissions.ts),
// same as /deck — no per-page check needed here.
export const metadata = { title: 'Mission Control' }

export default function MissionControlPage() {
  return <MissionControlShell />
}
