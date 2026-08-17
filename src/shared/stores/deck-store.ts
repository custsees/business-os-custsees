import { create } from 'zustand'
import type { DeckOverview } from '@/features/deck/types'

// Estado compartido del Command Deck: una sola carga del overview alimenta
// todas las vistas (cambiar de vista no refetchea). Demo mode (demo-mode
// epic, PRP 03) ya NO vive aquí — viene del cookie compartido
// (`useDemoMode()`), no de un campo propio de este store; `useDeckOverview`
// lo lee directamente.
interface DeckState {
  overview: DeckOverview | null
  loading: boolean
  scanning: boolean
  error: string | null
  setOverview: (overview: DeckOverview | null) => void
  setLoading: (loading: boolean) => void
  setScanning: (scanning: boolean) => void
  setError: (error: string | null) => void
}

export const useDeckStore = create<DeckState>((set) => ({
  overview: null,
  loading: false,
  scanning: false,
  error: null,
  setOverview: (overview) => set({ overview }),
  setLoading: (loading) => set({ loading }),
  setScanning: (scanning) => set({ scanning }),
  setError: (error) => set({ error }),
}))
