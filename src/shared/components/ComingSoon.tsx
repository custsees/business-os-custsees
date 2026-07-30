'use client'

import { Construction } from 'lucide-react'

/**
 * Generic "not built yet" placeholder. Promoted out of `/deck` in PRP 25 —
 * once Deck rendered every one of its own views explicitly, a Deck-specific
 * copy had no reason to keep living there, and Capabilities' MCP tab needed
 * the exact same shape.
 */
export function ComingSoon({ title, body }: { title: string; body: string }) {
  return (
    <div className="deck-fade-in flex h-full min-h-[300px] items-center justify-center">
      <div className="deck-card flex max-w-md flex-col items-center gap-3 px-8 py-10 text-center">
        <Construction className="size-8 text-primary" aria-hidden="true" />
        <h2 className="text-sm font-semibold">{title}</h2>
        <p className="text-xs text-muted">{body}</p>
      </div>
    </div>
  )
}
