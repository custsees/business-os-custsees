'use client'

import { useCallback } from 'react'
import { useRouter } from 'next/navigation'

/**
 * AI-first conversational path: pre-fills the chat input with a draft and opens
 * the chat. It NEVER auto-sends — the chat reads `?draft=` and only sets the
 * input. Gate the buttons that use this behind owner access (the chat is
 * owner-only). This is how "mirror" surfaces hand an action to the agent instead
 * of adding operate-buttons of their own.
 *
 * Forces a fresh, empty conversation before navigating. ChatPanel restores
 * whatever session is parked in sessionStorage's `mc_activeChatSessionId` on
 * mount (its tab-switch continuity feature) — without clearing it, a draft
 * handed off from here silently lands in whatever unrelated conversation the
 * user last had open, mixing that context into this one. `handleNewChat`
 * clears the same key for the same reason when the user hits "New Chat" from
 * inside an already-mounted chat.
 */
export function useAskAgent() {
  const router = useRouter()
  return useCallback(
    (draft: string) => {
      try { sessionStorage.removeItem('mc_activeChatSessionId') } catch { /* private mode */ }
      router.push(`/chat?draft=${encodeURIComponent(draft)}`)
    },
    [router],
  )
}
