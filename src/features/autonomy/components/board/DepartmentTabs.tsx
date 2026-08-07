'use client'

import { useCatalog } from '../../data/CatalogProvider'
import { departmentColorVar } from '../../lib/department-color'

interface DepartmentTabsProps {
  activeId: string
  onSelect: (id: string) => void
  locale: 'es' | 'en'
}

export function DepartmentTabs({ activeId, onSelect, locale }: DepartmentTabsProps) {
  const catalog = useCatalog()
  const departments = catalog.getDepartments(locale)

  return (
    <div data-tour="autonomy.department-tabs" role="tablist" className="flex items-center gap-4 overflow-x-auto border-b border-border-subtle px-1 mb-4">
      {departments.map((dept) => {
        const isActive = dept.id === activeId
        return (
          <button
            key={dept.id}
            role="tab"
            aria-selected={isActive}
            onClick={() => onSelect(dept.id)}
            className={`shrink-0 whitespace-nowrap pb-2.5 pt-1 text-sm font-medium border-b-2 transition-colors ${
              isActive ? 'text-foreground' : 'text-muted hover:text-foreground/80 border-transparent'
            }`}
            style={isActive ? { borderColor: departmentColorVar(dept) } : undefined}
          >
            {dept.name}
          </button>
        )
      })}
    </div>
  )
}
