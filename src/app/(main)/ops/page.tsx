'use client'
import { Suspense, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'

// /ops folded into /deck (Sessions/Conversations/Logs) and /capabilities
// (Automations) in PRP 25 — this route is now a pure redirect so old
// bookmarks/links still land somewhere real instead of 404ing.
function OpsRedirect() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const view = searchParams.get('view')

  useEffect(() => {
    router.replace(view === 'cron' ? '/capabilities?tab=automations' : '/deck?view=logs')
  }, [view, router])

  return null
}

export default function OpsPage() {
  return (
    <Suspense fallback={null}>
      <OpsRedirect />
    </Suspense>
  )
}
