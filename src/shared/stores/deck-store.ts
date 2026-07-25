import { create } from 'zustand'
import type { DeckOverview } from '@/features/deck/types'

// Estado compartido del Command Deck: una sola carga del overview alimenta
// todas las vistas (cambiar de vista no refetchea). `demo` activa ?mock=1
// (datos de demostración deterministas — ver features/deck/lib/mock.ts).
interface DeckState {
  overview: DeckOverview | null
  loading: boolean
  scanning: boolean
  error: string | null
  demo: boolean
  setOverview: (overview: DeckOverview | null) => void
  setLoading: (loading: boolean) => void
  setScanning: (scanning: boolean) => void
  setError: (error: string | null) => void
  setDemo: (demo: boolean) => void
}

export const useDeckStore = create<DeckState>((set) => ({
  overview: null,
  loading: false,
  scanning: false,
  error: null,
  demo: false,
  setOverview: (overview) => set({ overview }),
  setLoading: (loading) => set({ loading }),
  setScanning: (scanning) => set({ scanning }),
  setError: (error) => set({ error }),
  setDemo: (demo) => set({ demo }),
}))
