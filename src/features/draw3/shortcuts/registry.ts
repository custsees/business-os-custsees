/**
 * Canvas v3 — Keyboard shortcuts registry.
 *
 * Single source of truth for every shortcut available inside `/draw3/[id]`.
 * Used by:
 *   - the keyboard handler in DrawEditor3 to react to keys
 *   - the Settings page (/settings) to render a reference table
 *
 * Add new shortcuts here so they show up automatically in the UI.
 *
 * `category` and `action` hold suffixes into settings.canvasShortcuts.categories.*
 * and settings.canvasShortcuts.actions.* (not literal text) — this registry is
 * purely reference data for the Settings page, not read by any functional code
 * outside it, so the values are plain translation-key suffixes.
 */

export type ShortcutCategory =
  | 'selection'
  | 'tools'
  | 'editing'
  | 'view'
  | 'zoom'
  | 'layers'
  | 'shapes'

export interface ShortcutEntry {
  keys: string         // e.g. "⌘D", "Shift+R", "Enter"
  action: string       // suffix into settings.canvasShortcuts.actions.*
  category: ShortcutCategory
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform)
const MOD = isMac ? '⌘' : 'Ctrl'
const UNDO_KEYS = isMac ? '⌘Z / Ctrl+Z' : 'Ctrl+Z'
const REDO_SHIFT_KEYS = isMac ? '⌘Shift+Z / Ctrl+Shift+Z' : 'Ctrl+Shift+Z'
const REDO_ALT_KEYS = isMac ? '⌘Y / Ctrl+Y' : 'Ctrl+Y'

export const CANVAS_SHORTCUTS: ShortcutEntry[] = [
  // Seleccion
  { keys: 'V', action: 'selectTool', category: 'selection' },
  { keys: 'H', action: 'panCanvas', category: 'selection' },
  { keys: 'Esc', action: 'deselectAll', category: 'selection' },
  { keys: `${MOD}+A`, action: 'selectAll', category: 'selection' },

  // Herramientas
  { keys: 'R', action: 'rectangle', category: 'tools' },
  { keys: 'O', action: 'oval', category: 'tools' },
  { keys: 'D', action: 'diamond', category: 'tools' },
  { keys: 'T', action: 'triangle', category: 'tools' },
  { keys: 'L', action: 'line', category: 'tools' },
  { keys: 'A', action: 'arrow', category: 'tools' },
  { keys: 'C', action: 'curvedArrow', category: 'tools' },
  { keys: 'F', action: 'frame', category: 'tools' },
  { keys: 'N', action: 'stickyNote', category: 'tools' },
  { keys: 'T', action: 'text', category: 'tools' },
  { keys: 'I', action: 'image', category: 'tools' },
  { keys: 'P', action: 'pen', category: 'tools' },
  { keys: 'E', action: 'eraser', category: 'tools' },

  // Edicion
  { keys: UNDO_KEYS, action: 'undo', category: 'editing' },
  { keys: REDO_SHIFT_KEYS, action: 'redo', category: 'editing' },
  { keys: REDO_ALT_KEYS, action: 'redoAlt', category: 'editing' },
  { keys: `${MOD}+D`, action: 'duplicateSelection', category: 'editing' },
  { keys: `${MOD}+C`, action: 'copy', category: 'editing' },
  { keys: `${MOD}+X`, action: 'cut', category: 'editing' },
  { keys: `${MOD}+V`, action: 'paste', category: 'editing' },
  { keys: 'Del / Backspace', action: 'deleteSelection', category: 'editing' },
  { keys: 'Enter', action: 'editSelectedElement', category: 'editing' },

  // Capas
  { keys: `${MOD}+]`, action: 'bringToFront', category: 'layers' },
  { keys: `${MOD}+[`, action: 'sendToBack', category: 'layers' },
  { keys: `${MOD}+G`, action: 'toggleGroup', category: 'layers' },
  { keys: `${MOD}+Shift+G`, action: 'ungroup', category: 'layers' },

  // Vista
  { keys: '⌥1', action: 'fitView', category: 'view' },
  { keys: `${MOD}+0`, action: 'resetZoom', category: 'view' },
  { keys: '?', action: 'showShortcuts', category: 'view' },

  // Zoom
  { keys: `${MOD}+= / ${MOD}++`, action: 'zoomIn', category: 'zoom' },
  { keys: `${MOD}+-`, action: 'zoomOut', category: 'zoom' },
  { keys: `${MOD}+Scroll`, action: 'zoomWithWheel', category: 'zoom' },

  // Formas (rapidos)
  { keys: 'Doble click', action: 'editTextOrComment', category: 'shapes' },
  { keys: `${MOD}+Click / Shift+Click`, action: 'addOrRemoveFromSelection', category: 'shapes' },
  { keys: 'Shift+Drag', action: 'constrainProportions', category: 'shapes' },
  { keys: 'Alt+Drag', action: 'duplicateByDragging', category: 'shapes' },
]

export function shortcutsByCategory(): Record<ShortcutCategory, ShortcutEntry[]> {
  const out = {} as Record<ShortcutCategory, ShortcutEntry[]>
  for (const entry of CANVAS_SHORTCUTS) {
    if (!out[entry.category]) out[entry.category] = []
    out[entry.category].push(entry)
  }
  return out
}
