import { getTranslations } from 'next-intl/server'
import { UpdatePasswordForm } from '@/features/auth/components'

export default async function UpdatePasswordPage() {
  const t = await getTranslations('auth.updatePassword')
  return (
    <div className="w-full max-w-xs sm:max-w-sm">
      <div className="titanium-bezel w-full">
        <div className="titanium-screen p-6 sm:p-8">
          <div className="text-center mb-8">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">{t('title')}</h1>
            <p className="mt-2 text-sm text-muted">{t('subtitle')}</p>
          </div>
          <UpdatePasswordForm />
        </div>
      </div>
    </div>
  )
}
