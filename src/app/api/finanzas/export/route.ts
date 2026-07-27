import { NextResponse } from 'next/server'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { getModuleState } from '@/lib/modules'
import type { FinanceAccount, FinanceMovement } from '@/features/finances/types/finances'

// GET /api/finanzas/export?range=30d|3m|6m|12m&source=imported|captured (PRP 06)
//
// Financial records with no export is lock-in on the family's own data. This is
// deliberately the plainest possible CSV: one row per movement, no pivots, no
// formatting — something a spreadsheet, an accountant, or a future migration
// can all read without this app existing.
//
// Session-only (no bearer): this is a human pressing "export" in a browser.
// An agent that wants the data already has /api/finanzas.

const RANGE_DAYS: Record<string, number> = { '30d': 30, '3m': 90, '6m': 180, '12m': 365 }
const FINANCE_TZ = process.env.FINANCE_TZ ?? 'America/Mexico_City'

/**
 * Excel and Sheets treat a leading =, +, - or @ as a formula. A merchant name
 * like "=SUM(A1)" in a bank statement would execute on open — so any such cell
 * gets a leading apostrophe. This is CSV injection, and a statement is exactly
 * the kind of file whose text comes from somewhere you don't control.
 */
function csvCell(value: unknown): string {
  if (value == null) return ''
  let s = String(value)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export async function GET(request: Request) {
  if (!(await isOwnerOrAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const { enabled } = await getModuleState('finances')
  if (!enabled) {
    return NextResponse.json({ error: 'The finances module is disabled for this installation' }, { status: 404 })
  }

  const { searchParams } = new URL(request.url)
  const rangeParam = searchParams.get('range') ?? '30d'
  const range = rangeParam in RANGE_DAYS ? rangeParam : '30d'
  const source = searchParams.get('source')

  const todayISO = new Date().toLocaleDateString('en-CA', { timeZone: FINANCE_TZ })
  const start = new Date(`${todayISO}T12:00:00Z`)
  start.setUTCDate(start.getUTCDate() - (RANGE_DAYS[range] - 1))
  const fromISO = start.toISOString().slice(0, 10)

  const service = createServiceClient()
  const [{ data: rows, error }, { data: accountRows }] = await Promise.all([
    service.from('finance_movements').select('*').gte('date', fromISO).order('date', { ascending: false }),
    service.from('finance_accounts').select('id, name, kind, currency'),
  ])
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const accounts = (accountRows ?? []) as FinanceAccount[]
  const nameById = new Map(accounts.map((a) => [a.id, a.name]))
  let movements = (rows ?? []) as FinanceMovement[]
  if (source === 'imported') movements = movements.filter((m) => m.source_document_id)
  if (source === 'captured') movements = movements.filter((m) => !m.source_document_id)

  const header = [
    'date', 'type', 'account', 'counter_account', 'currency', 'amount',
    'category', 'note', 'registered_by', 'source', 'source_document_id',
    'is_correction', 'created_at',
  ]
  const lines = [header.join(',')]
  for (const m of movements) {
    lines.push([
      m.date,
      m.type,
      nameById.get(m.account_id) ?? m.account_id,
      m.counter_account_id ? (nameById.get(m.counter_account_id) ?? m.counter_account_id) : '',
      m.currency,
      m.amount,
      m.category ?? '',
      m.note ?? '',
      m.registered_by,
      m.source_document_id ? 'statement' : 'captured',
      m.source_document_id ?? '',
      m.is_correction ? 'true' : 'false',
      m.created_at,
    ].map(csvCell).join(','))
  }

  // BOM so Excel opens UTF-8 accents correctly — without it "Bebés" arrives
  // mangled on the most common spreadsheet on earth.
  const csv = `﻿${lines.join('\r\n')}\r\n`
  return new NextResponse(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="movimientos-${range}${source ? `-${source}` : ''}-${todayISO}.csv"`,
      'cache-control': 'no-store',
    },
  })
}
