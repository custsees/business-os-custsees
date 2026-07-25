import { Suspense } from 'react'
import { DeckShell } from '@/features/deck/components/DeckShell'

// Command Deck (epic command-deck) — el observatorio de la instalación.
// Wrapper fino por convención; la superficie vive en features/deck.
export default function DeckPage() {
  return (
    <Suspense fallback={null}>
      <DeckShell />
    </Suspense>
  )
}
