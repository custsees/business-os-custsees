'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { headers, cookies } from 'next/headers'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { isEmailAllowed, getRoleForEmail } from '@/lib/auth-config'
import { checkRateLimit, recordAttempt } from '@/lib/rate-limit'
import { LOCALE_COOKIE, isLocale, type Locale } from '@/i18n/config'

function localeFromAcceptLanguage(headersList: Headers): Locale | null {
  const preferred = headersList.get('accept-language')?.split(',')[0]?.split('-')[0]?.trim()
  return isLocale(preferred) ? preferred : null
}

function getClientIp(headersList: Headers): string {
  const forwarded = headersList.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return headersList.get('x-real-ip') || 'unknown'
}

export async function login(formData: FormData) {
  const t = await getTranslations('auth.errors')
  const headersList = await headers()
  const ip = getClientIp(headersList)

  const { allowed, retryAfterDays } = await checkRateLimit(ip)
  if (!allowed) {
    return { error: t('tooManyAttempts', { days: retryAfterDays }) }
  }

  const email = (formData.get('email') as string).toLowerCase().trim()

  if (!isEmailAllowed(email)) {
    await recordAttempt(ip, email, false)
    return { error: t('accessDenied') }
  }

  const supabase = await createClient()

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: formData.get('password') as string,
  })

  if (error) {
    await recordAttempt(ip, email, false)
    return { error: error.message }
  }

  await recordAttempt(ip, email, true)

  // Mirror the authoritative profiles.locale into the cookie so a login from
  // a new device/browser reads the right language immediately, not whatever
  // Accept-Language happened to set on first visit.
  if (data.user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('locale')
      .eq('id', data.user.id)
      .single()
    if (isLocale(profile?.locale)) {
      const cookieStore = await cookies()
      cookieStore.set(LOCALE_COOKIE, profile.locale, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
    }
  }

  const next = formData.get('next') as string | null
  const redirectTo = next && next.startsWith('/') && !next.startsWith('//') ? next : '/'

  revalidatePath('/', 'layout')
  redirect(redirectTo)
}

export async function signup(formData: FormData) {
  const t = await getTranslations('auth.errors')
  const email = (formData.get('email') as string).toLowerCase().trim()

  if (!isEmailAllowed(email)) {
    return { error: t('accessDenied') }
  }

  const supabase = await createClient()

  const { data, error } = await supabase.auth.signUp({
    email,
    password: formData.get('password') as string,
  })

  if (error) {
    return { error: error.message }
  }

  // Set role and email on profile after signup. Uses the service client
  // deliberately: when Supabase requires email confirmation, signUp() returns
  // no active session yet, so the RLS-scoped `supabase` client silently drops
  // this write (profiles_update_self requires auth.uid() = id, which is unset
  // pre-confirmation) — the row is left at the trigger's default role
  // ('member'), which never gets corrected for an owner/admin email. Safe to
  // bypass RLS here because both the value (role, derived from server-only
  // env via getRoleForEmail) and the target row (data.user.id, freshly minted
  // by the signUp() call above) are fully server-determined — no client input
  // reaches either.
  if (data.user) {
    const role = getRoleForEmail(email)
    const locale = localeFromAcceptLanguage(await headers())
    await createServiceClient()
      .from('profiles')
      .update({ role, email, ...(locale ? { locale } : {}) })
      .eq('id', data.user.id)
    if (locale) {
      const cookieStore = await cookies()
      cookieStore.set(LOCALE_COOKIE, locale, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
    }
  }

  revalidatePath('/', 'layout')
  redirect('/')
}

export async function signout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  revalidatePath('/', 'layout')
  redirect('/login')
}

export async function resetPassword(formData: FormData) {
  const t = await getTranslations('auth.errors')
  const email = (formData.get('email') as string).toLowerCase().trim()

  if (!isEmailAllowed(email)) {
    return { error: t('accessDenied') }
  }

  const supabase = await createClient()

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl}/update-password`,
  })

  if (error) {
    return { error: error.message }
  }

  return { success: true }
}

export async function updatePassword(formData: FormData) {
  const supabase = await createClient()
  const password = formData.get('password') as string

  const { error } = await supabase.auth.updateUser({ password })

  if (error) {
    return { error: error.message }
  }

  revalidatePath('/', 'layout')
  redirect('/')
}

export async function updateAvatar(formData: FormData) {
  const t = await getTranslations('auth.errors')
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { error: t('notAuthenticated') }
  }

  const file = formData.get('avatar') as File
  if (!file || file.size === 0) {
    return { error: t('noFileProvided') }
  }

  if (file.size > 2 * 1024 * 1024) {
    return { error: t('fileTooLarge') }
  }

  const allowed = ['image/jpeg', 'image/png', 'image/webp']
  if (!allowed.includes(file.type)) {
    return { error: t('invalidFileType') }
  }

  const ext = file.type.split('/')[1] === 'jpeg' ? 'jpg' : file.type.split('/')[1]
  const path = `${user.id}/avatar.${ext}`

  const { error: uploadError } = await supabase.storage
    .from('avatars')
    .upload(path, file, { upsert: true })

  if (uploadError) {
    return { error: uploadError.message }
  }

  const { data: { publicUrl } } = supabase.storage
    .from('avatars')
    .getPublicUrl(path)

  const avatarUrl = `${publicUrl}?v=${Date.now()}`

  const { error: updateError } = await supabase
    .from('profiles')
    .update({ avatar_url: avatarUrl, updated_at: new Date().toISOString() })
    .eq('id', user.id)

  if (updateError) {
    return { error: updateError.message }
  }

  revalidatePath('/', 'layout')
  return { success: true, avatar_url: avatarUrl }
}

export async function updateLocale(locale: Locale) {
  const t = await getTranslations('auth.errors')
  if (!isLocale(locale)) {
    return { error: t('invalidLocale') }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { error: t('notAuthenticated') }
  }

  const { error } = await supabase
    .from('profiles')
    .update({ locale, updated_at: new Date().toISOString() })
    .eq('id', user.id)

  if (error) {
    return { error: error.message }
  }

  const cookieStore = await cookies()
  cookieStore.set(LOCALE_COOKIE, locale, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })

  revalidatePath('/', 'layout')
  return { success: true }
}

export async function updateProfile(formData: FormData) {
  const t = await getTranslations('auth.errors')
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { error: t('notAuthenticated') }
  }

  const { error } = await supabase
    .from('profiles')
    .update({
      full_name: formData.get('full_name') as string,
      updated_at: new Date().toISOString(),
    })
    .eq('id', user.id)

  if (error) {
    return { error: error.message }
  }

  revalidatePath('/', 'layout')
  return { success: true }
}
