import { useTranslations, useLocale } from 'next-intl'
import { Sparkles, Layers } from 'lucide-react'
import type { Blueprint } from '../../data'
import { useCatalog } from '../../data/CatalogProvider'
import type { BlueprintCoverageResult } from '../../lib/suggest-blueprint-coverage'
import { BlueprintCoverageBadge } from './BlueprintCoverageBadge'

interface BlueprintCardProps {
  blueprint: Blueprint
  coverage?: BlueprintCoverageResult
  /** False when fleet inventory couldn't be checked (member session, or
   * daemon offline) — an 'unfulfilled' coverage status is then unconfirmed,
   * not evidence of absence. See BlueprintCoverageBadge. */
  hasInventory?: boolean
  onClick?: () => void
  /** True for exactly one card across the whole catalog — the "hire a
   * blueprint" tour's anchor (guided-tour epic, PRP 05). Same
   * duplicate-id hazard JobCard's isTourAnchor (PRP 03) exists to avoid.
   * Also threaded into BlueprintCoverageBadge, which carries its own,
   * nested anchor on the same card. */
  isTourAnchor?: boolean
}

export function BlueprintCard({ blueprint, coverage, hasInventory = true, onClick, isTourAnchor }: BlueprintCardProps) {
  const t = useTranslations('autonomy.blueprints')
  const rawLocale = useLocale()
  const locale = rawLocale === 'en' ? 'en' : 'es'
  const catalog = useCatalog()

  const dept = catalog.getBlueprintDepartment(blueprint.id, locale)

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (onClick && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault()
      onClick()
    }
  }

  const cardClassName = `group relative flex flex-col justify-between rounded-xl border border-border-subtle bg-card/70 p-4 backdrop-blur-md shadow-sm transition-all duration-200 hover:border-gold/40 hover:shadow-md ${
    onClick ? 'cursor-pointer focus:outline-none focus:ring-2 focus:ring-gold/40' : ''
  }`

  const body = (
    <>
      <div>
        {/* Header: Department Badge, ID & Coverage Status */}
        <div className="flex items-start justify-between gap-2 mb-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {dept ? (
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider shadow-2xs"
                style={{
                  backgroundColor: `color-mix(in srgb, ${dept.color} 15%, transparent)`,
                  color: dept.color,
                  border: `1px solid color-mix(in srgb, ${dept.color} 30%, transparent)`,
                }}
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: dept.color }} />
                {dept.name}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-muted/20 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-muted uppercase tracking-wider">
                <Layers className="size-3 text-muted" />
                {t('generalCategory')}
              </span>
            )}
            <span className="font-mono text-[10px] text-muted opacity-60">
              {blueprint.id}
            </span>
          </div>

          <BlueprintCoverageBadge coverage={coverage} hasInventory={hasInventory} isTourAnchor={isTourAnchor} />
        </div>

        {/* Blueprint Title */}
        <h3 className="font-serif text-sm font-bold text-foreground group-hover:text-gold transition-colors">
          {blueprint.name}
        </h3>

        {/* Blueprint Description */}
        <p className="mt-1.5 text-xs text-muted leading-relaxed line-clamp-3">
          {blueprint.description}
        </p>
      </div>

      {/* Prerequisites / Requirements Tag */}
      {blueprint.requires && (
        <div className="mt-3.5 flex items-center gap-1.5 border-t border-border-subtle/50 pt-2.5 font-mono text-[10px] text-muted">
          <Sparkles className="size-3 text-gold shrink-0" />
          <span className="font-semibold">{t('requires')}:</span>
          <span className="truncate text-foreground/80">{blueprint.requires}</span>
        </div>
      )}
    </>
  )

  // Literal data-tour anchor (guided-tour epic PRP 05) — anchors.test.ts
  // scans src/ for the plain string `data-tour="blueprints.card"`; a
  // computed/spread attribute would silently stop being verified, so this
  // stays its own branch rather than a dynamic prop on a single shared div.
  if (isTourAnchor) {
    return (
      <div
        data-tour="blueprints.card"
        role={onClick ? 'button' : undefined}
        tabIndex={onClick ? 0 : undefined}
        onClick={onClick}
        onKeyDown={handleKeyDown}
        className={cardClassName}
      >
        {body}
      </div>
    )
  }

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      className={cardClassName}
    >
      {body}
    </div>
  )
}
