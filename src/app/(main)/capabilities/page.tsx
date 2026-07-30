import { Suspense } from 'react'
import { CapabilitiesShell } from '@/features/capabilities/components/CapabilitiesShell'

// /capabilities (PRP 25) — Integrations / Skills / Agents / MCP / Automations /
// Credentials. Thin wrapper by convention; the surface lives in features/capabilities.
export default function CapabilitiesPage() {
  return (
    <Suspense fallback={null}>
      <CapabilitiesShell />
    </Suspense>
  )
}
