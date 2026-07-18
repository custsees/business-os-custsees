import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { SignupForm } from '@/features/auth/components'

export default async function SignupPage() {
  const t = await getTranslations('auth.signup')
  return (
    <div className="w-full max-w-xs sm:max-w-sm">
      <div className="titanium-bezel w-full">
        <div className="titanium-screen p-6 sm:p-8">
          <div className="text-center mb-8">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">{t('title')}</h1>
            <p className="mt-2 text-sm text-muted">{t('subtitle')}</p>
          </div>
          <SignupForm />
        </div>
      </div>

      <p className="text-center text-sm text-muted/80 mt-6">
        {t('haveAccount')}{' '}
        <Link href="/login" className="text-foreground/70 hover:text-foreground transition-colors duration-200">
          {t('signIn')}
        </Link>
      </p>
    </div>
  )
}
