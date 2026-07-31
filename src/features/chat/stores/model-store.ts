import { create } from 'zustand'

// ─── Modelo activo del agente ─────────────────────────────────────────────────
//
// Fuente de verdad compartida entre superficies: useChat la alimenta (fetch al
// montar + eventos model_changed/usage del SSE) y la leen el Header móvil y el
// header de ChatPanel. Un solo store evita prop-drilling entre el shell y el chat.
//
// Deliberadamente SIN un mapa de ids propio (PRP 26): esa lista vivía aquí
// duplicada respecto al catálogo real del daemon (daemon/src/agent/models.ts)
// y ya había divergido — 4 de 7 ids no existían del otro lado. El nombre
// "bonito" para el modelo activo se deriva por regex; el catálogo CURADO con
// nombres propios llega vía /api/chat/models (ModelPicker), no desde aquí.

/** "claude-opus-5[1m]" → "Opus 5" (fallback razonable para cualquier id, curado o descubierto) */
export function modelDisplayName(id: string | null | undefined): string | null {
  if (!id) return null
  const base = id.replace(/\[[^\]]+\]$/, '') // sufijo de contexto del SDK: [1m]
  const pretty = base
    .replace(/^claude-/, '')
    .replace(/-\d{8,}$/, '') // sufijo de fecha (haiku-4-5-20251001)
    .replace(/-(\d+)-(\d+)$/, ' $1.$2')
    .replace(/-(\d+)$/, ' $1')
    .replace(/-/g, ' ')
  return pretty.charAt(0).toUpperCase() + pretty.slice(1)
}

interface ModelState {
  /** id canónico del modelo activo (ej. 'claude-opus-4-8'), null = aún sin resolver */
  model: string | null
  setModel: (model: string | null) => void
}

export const useModelStore = create<ModelState>((set) => ({
  model: null,
  setModel: (model) => set({ model }),
}))
