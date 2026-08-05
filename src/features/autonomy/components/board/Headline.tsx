'use client'

import { useTranslations } from 'next-intl'
import { useCatalog } from '../../data/CatalogProvider'
import { departmentColorVar } from '../../lib/department-color'

/**
 * Headline sentence with computed numbers — never authored, per PRP 02's
 * accessor rule and the epic's own invariant: the source's headline copy is
 * wrong on 3 of 7 departments because it was hand-written instead of
 * computed. Changing the catalog changes this sentence automatically.
 */
export function Headline({ departmentId, locale }: { departmentId: string; locale: 'es' | 'en' }) {
  const t = useTranslations('autonomy.board')
  const catalog = useCatalog()
  const dept = catalog.getDepartments(locale).find((d) => d.id === departmentId)
  const jobs = catalog.getJobsByDepartment(departmentId, locale)
  const autonomous = jobs.filter((j) => j.autonomy === 'autonomous').length
  const assisted = jobs.filter((j) => j.autonomy === 'assisted').length

  return (
    <div className="mb-4">
      <h1 className="text-lg font-bold text-foreground">
        <span style={{ color: departmentColorVar(departmentId) }}>{dept?.name}</span>
        {' · '}
        <span className="text-muted font-medium">{t('rolloutSuffix')}</span>
      </h1>
      <p className="text-sm text-muted/80 mt-0.5">
        {t.rich('summary', {
          autonomous,
          total: jobs.length,
          assisted,
          bold: (chunks) => <strong className="text-foreground/85 font-semibold">{chunks}</strong>,
        })}
      </p>
    </div>
  )
}
