import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

export default async function CheckEmailPage() {
  const t = await getTranslations('auth.checkEmail')
  return (
    <div className="w-full max-w-xs sm:max-w-sm">
      <div className="titanium-bezel w-full">
        <div className="titanium-screen p-6 sm:p-8 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{t('title')}</h1>
          <p className="mt-4 text-sm text-muted leading-relaxed">
            {t('body')}
          </p>
          <Link
            href="/login"
            className="inline-block mt-6 text-sm text-muted hover:text-foreground/75 transition-colors duration-200"
          >
            {t('backToLogin')}
          </Link>
        </div>
      </div>
    </div>
  )
}
