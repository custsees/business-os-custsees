import { useTranslations } from 'next-intl'

/** Three swatches using the exact lane fills — self-documenting (chart-spec
 * §9). Never a department colour: this legend explains autonomy, not
 * department identity. */
export function Legend() {
  const t = useTranslations('autonomy.board.lane')
  const items: { autonomy: 'manual' | 'assisted' | 'autonomous'; bg: string }[] = [
    { autonomy: 'manual', bg: 'var(--autonomy-lane-1)' },
    { autonomy: 'assisted', bg: 'var(--autonomy-lane-2)' },
    { autonomy: 'autonomous', bg: 'var(--autonomy-lane-3)' },
  ]
  return (
    <div className="flex items-center gap-3 text-[11px] text-muted">
      {items.map(({ autonomy, bg }) => (
        <span key={autonomy} className="inline-flex items-center gap-1.5">
          <span
            className="size-2.5 rounded-[3px] border border-border-subtle"
            style={{ background: bg }}
            aria-hidden="true"
          />
          {t(`${autonomy}.name`)}
        </span>
      ))}
    </div>
  )
}
