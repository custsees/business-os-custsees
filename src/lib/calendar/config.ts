// Calendar bridge configuration.
//   OBJECTIVE_CALENDAR_ID — optional calendar id whose all-day events are "daily objectives"
//
// Which Google accounts back the calendar (1-2, "personal"/"business") lives in
// the calendar_oauth_connections table now, populated via Settings' "Connect
// Google Calendar" button (OAuth) instead of GOOGLE_CALENDAR_ACCOUNT[/_SECONDARY]
// env vars + the gog CLI. The primary/first-connected account is typed
// 'personal', an optional second 'business'. Non-owner roles only ever see the
// secondary (shared) account, if one is configured.
import { createServiceClient } from '@/lib/supabase/service'
import type { CalendarAccountType } from '@/features/calendar/types'

export const OBJECTIVE_CALENDAR_ID = (process.env.OBJECTIVE_CALENDAR_ID ?? '').trim() || null

export interface ConfiguredAccount {
  email: string
  type: CalendarAccountType
}

const CACHE_TTL_MS = 30_000
let cache: { data: ConfiguredAccount[]; expires: number } | null = null

/** Called from the OAuth callback/disconnect routes so a just-changed connection is visible immediately. */
export function invalidateConfiguredAccountsCache(): void {
  cache = null
}

export async function getConfiguredAccounts(): Promise<ConfiguredAccount[]> {
  if (cache && cache.expires > Date.now()) return cache.data

  const service = createServiceClient()
  const { data, error } = await service
    .from('calendar_oauth_connections')
    .select('account_email, account_type')
    .order('account_type', { ascending: true })

  const accounts: ConfiguredAccount[] = error || !data
    ? []
    : data.map((row) => ({ email: row.account_email as string, type: row.account_type as CalendarAccountType }))

  cache = { data: accounts, expires: Date.now() + CACHE_TTL_MS }
  return accounts
}

/** Accounts the bridge is allowed to touch (all connected accounts). */
export async function getAllowedAccounts(): Promise<string[]> {
  return (await getConfiguredAccounts()).map((account) => account.email)
}

export async function getAccountTypeByEmail(): Promise<Record<string, CalendarAccountType>> {
  const accounts = await getConfiguredAccounts()
  return Object.fromEntries(accounts.map((account) => [account.email, account.type]))
}

export async function getEmailByAccountType(): Promise<Record<CalendarAccountType, string>> {
  const accounts = await getConfiguredAccounts()
  const personal = accounts.find((account) => account.type === 'personal')?.email ?? ''
  const business = accounts.find((account) => account.type === 'business')?.email ?? ''
  return { personal, business: business || personal }
}

export async function isCalendarConfigured(): Promise<boolean> {
  return (await getAllowedAccounts()).length > 0
}

/** Accounts a given role may read/write: owner sees all, others only the secondary (business). */
export async function getAccountsForRole(role: string | null | undefined): Promise<string[]> {
  const accounts = await getConfiguredAccounts()
  if (role === 'owner') return accounts.map((account) => account.email)
  const business = accounts.find((account) => account.type === 'business')
  return business ? [business.email] : []
}
