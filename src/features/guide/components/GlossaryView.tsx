'use client'

import { useTranslations } from 'next-intl'
import { GLOSSARY_CORE_IDEAS } from '../data/glossary'
import { GlossaryTermsCatalog } from './GlossaryTermsCatalog'

/** The Glossary tab (guide-glossary epic, PRP 02): intro + the 10 core
 * ideas as sequential, numbered cards. The searchable term catalog that
 * follows this section in the source layout is PRP 03. */
export function GlossaryView() {
  const t = useTranslations('guide.glossary')

  return (
    <div className="mt-6 flex flex-col gap-6">
      <div>
        <h2 className="text-sm font-semibold text-foreground">{t('title')}</h2>
        <p className="mt-1 text-xs text-muted">{t('subtitle')}</p>
      </div>

      <section>
        <h2 className="text-sm font-semibold text-foreground">{t('coreIdeas.title')}</h2>
        <p className="mt-1 text-xs text-muted">{t('coreIdeas.subtitle')}</p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {GLOSSARY_CORE_IDEAS.map((id, i) => (
            <article key={id} className="rounded-xl border border-border-subtle bg-card/40 p-4">
              <h3 className="text-sm font-semibold text-foreground">
                {i + 1}. {t(`coreIdeas.items.${id}.title`)}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                {t(`coreIdeas.items.${id}.body`)}
              </p>
            </article>
          ))}
        </div>
      </section>

      <p className="text-xs leading-relaxed text-muted">{t('stackIntro')}</p>

      <GlossaryTermsCatalog />
    </div>
  )
}
