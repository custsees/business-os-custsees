import { NextResponse } from 'next/server'
import { hasSession } from '@/lib/role-auth'
import { getModuleStates } from '@/lib/modules'

// GET /api/modules — which modules this installation runs, for any signed-in
// role. The sidebar needs it to hide nav entries for surfaces this
// installation doesn't have (family-finance epic, PRP 01).
//
// Readable by every role on purpose: hiding a nav entry isn't a permission
// decision, it's a "this surface doesn't exist here" statement. Role gating
// stays in src/lib/permissions.ts, unchanged and independent.
export async function GET() {
  if (!(await hasSession())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const states = await getModuleStates()
  return NextResponse.json({ modules: Object.values(states) })
}
