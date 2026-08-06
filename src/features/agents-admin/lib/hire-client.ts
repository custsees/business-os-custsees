import { createClient } from '@/lib/supabase/client'

export type HireOutcome = { ok: true; id: string } | { ok: false; error: string }

/**
 * agent-blueprint-hiring-flow PRP 03 — the Hire button's call to PRP 01's
 * endpoint. A standalone function rather than a method on `useAgentFleet()`:
 * the caller here (BlueprintDrawer, `/autonomia`) has no reason to load that
 * hook's full agent list just to fire one mutation, and this mirrors the
 * `authedFetch` pattern every other feature-scoped hook in this app already
 * duplicates locally rather than sharing (see useAgentFleet.ts,
 * useGoogleCalendarConnections.ts, useLocalEventSources.ts, …).
 */
export async function hireBlueprint(blueprintId: string, mode: 'business' | 'family'): Promise<HireOutcome> {
  try {
    const supabase = createClient()
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return { ok: false, error: 'No session' }
    const res = await fetch('/api/settings/agents/hire', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ blueprintId, mode }),
    })
    const body = await res.json().catch(() => null)
    if (!res.ok) {
      return { ok: false, error: body?.error ?? 'No se pudo contratar el blueprint' }
    }
    return { ok: true, id: body.id }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}
