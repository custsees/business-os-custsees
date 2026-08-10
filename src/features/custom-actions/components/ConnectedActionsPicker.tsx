'use client'

import { useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'

export interface ConnectedActionPickerOption {
  id: string
  name: string
  provider: string
  active: boolean
}

interface ConnectedActionsPickerProps {
  actions: ConnectedActionPickerOption[]
  selectedIds: string[]
  onChange: (ids: string[]) => void
}

/** A separate, searchable grant axis; it is never part of static tool scope. */
export function ConnectedActionsPicker({ actions, selectedIds, onChange }: ConnectedActionsPickerProps) {
  const t = useTranslations('capabilities.integrations.connectedActions')
  const [query, setQuery] = useState('')
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return actions.filter((action) => !needle || `${action.name} ${action.provider}`.toLowerCase().includes(needle))
  }, [actions, query])
  function toggle(id: string) {
    onChange(selectedIds.includes(id) ? selectedIds.filter((item) => item !== id) : [...selectedIds, id])
  }
  return <div className="space-y-2 border border-border-subtle rounded-lg p-2 bg-card/30">
    <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('searchActions')} aria-label={t('searchActions')} className="w-full rounded-md border border-border-subtle bg-card/80 px-2.5 py-1 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-primary" />
    <div className="max-h-32 overflow-y-auto space-y-1 pr-1">
      {visible.length === 0 && <p className="text-[11px] text-muted">{t('noActionsMatch')}</p>}
      {visible.map((action) => {
        const selected = selectedIds.includes(action.id)
        return <div key={action.id} className="flex items-center gap-2 text-[11px]">
          <label className={`min-w-0 flex flex-1 items-center gap-1.5 ${action.active ? 'cursor-pointer text-foreground/80' : 'text-muted'}`}>
            <input type="checkbox" disabled={!action.active && !selected} checked={selected} onChange={() => toggle(action.id)} />
            <span className="truncate">{action.name} ({action.provider})</span>
          </label>
          {!action.active && selected && <><span className="deck-chip">{t('inactive')}</span><a href={`/capabilities?tab=integrations&action=${encodeURIComponent(action.id)}`} className="text-primary hover:underline">{t('manageAction')}</a></>}
        </div>
      })}
    </div>
  </div>
}
