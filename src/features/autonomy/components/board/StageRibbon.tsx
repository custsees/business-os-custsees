import { useTranslations } from 'next-intl'
import { useCatalog } from '../../data/CatalogProvider'
import { Pips } from './Pips'

/** Fixed 4-column header, same for every department (chart-spec §5). Shares
 * the exact column template with every LaneRow so headers and cells align. */
export function StageRibbon({ locale }: { locale: 'es' | 'en' }) {
  const t = useTranslations('autonomy.board')
  const catalog = useCatalog()
  const stages = catalog.getStages(locale)

  return (
    <div
      className="mb-3 rounded-xl border border-border-subtle overflow-hidden bg-transparent"
      style={{ display: 'grid', gridTemplateColumns: '11.75rem repeat(4, minmax(0, 1fr))', gap: '0.625rem' }}
    >
      <div className="p-3">
        <div className="text-[10px] font-extrabold uppercase tracking-[0.11em] text-muted/70">{t('rollout.order')}</div>
        <div className="text-[10px] text-muted/50 mt-0.5">{t('rollout.direction')}</div>
      </div>
      {stages.map((stage) => (
        <div key={stage.wave} className="solid-card p-3">
          <div className="flex items-center gap-1.5">
            <span className="flex size-4 items-center justify-center rounded-full bg-primary/15 text-[10px] font-bold text-primary">
              {stage.wave}
            </span>
            <span className="text-sm text-foreground/90">{stage.name}</span>
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-[10.5px] text-muted/70">{stage.sub}</span>
            <Pips n={stage.wave} />
          </div>
        </div>
      ))}
    </div>
  )
}
