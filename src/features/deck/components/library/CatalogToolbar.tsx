'use client'

import { useTranslations } from 'next-intl'
import { Search } from 'lucide-react'

export interface ChipOption {
  id: string
  label: string
}

export interface ChipGroup {
  id: string
  options: ChipOption[]
  /** null ⇒ "todos" activo. */
  value: string | null
  onChange: (id: string | null) => void
}

interface CatalogToolbarProps {
  search: string
  onSearch: (value: string) => void
  groups?: ChipGroup[]
  sort?: { options: ChipOption[]; value: string; onChange: (id: string) => void }
  count: number
}

// Toolbar compartida de las vistas de la Library: búsqueda + grupos de chips
// (filtros) + orden. Controlada — el estado vive en la URL (useDeckParams).
export function CatalogToolbar({ search, onSearch, groups = [], sort, count }: CatalogToolbarProps) {
  const t = useTranslations('deck.library')
  return (
    <div className="deck-fade-in mb-3 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <label className="deck-search">
          <Search className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="w-full bg-transparent text-xs outline-none placeholder:text-muted"
            aria-label={t('searchPlaceholder')}
          />
        </label>
        {sort && (
          <div className="ml-auto flex items-center gap-1" role="group" aria-label={t('sortLabel')}>
            <span className="text-[10px] uppercase tracking-wide text-muted">{t('sortLabel')}</span>
            {sort.options.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => sort.onChange(o.id)}
                className={`deck-chip-btn ${sort.value === o.id ? 'deck-chip-btn-active' : ''}`}
              >
                {o.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {groups.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {groups.map((group) => (
            <div key={group.id} className="flex flex-wrap items-center gap-1" role="group">
              <button
                type="button"
                onClick={() => group.onChange(null)}
                className={`deck-chip-btn ${group.value === null ? 'deck-chip-btn-active' : ''}`}
              >
                {t('filterAll')}
              </button>
              {group.options.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => group.onChange(group.value === o.id ? null : o.id)}
                  className={`deck-chip-btn ${group.value === o.id ? 'deck-chip-btn-active' : ''}`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          ))}
          <span className="ml-auto text-[11px] text-muted">{t('resultCount', { count })}</span>
        </div>
      )}
    </div>
  )
}
