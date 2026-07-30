import { NextResponse } from 'next/server'
import { isOwnerOrAdmin } from '@/lib/role-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { getModuleState } from '@/lib/modules'
import { resolvePeriod } from '@/features/finances/lib/period'
import type { FinanceAccount, FinanceMovement } from '@/features/finances/types/finances'

// GET /api/finanzas/export?range=30d|3m|6m|12m&source=imported|captured (PRP 06)
// Also accepts the calendar-period + account params of /api/finanzas (PRP 23):
//   ?year=2026 | ?year=2026&month=7 | ?from=&to=   and   ?accounts=id,id
//
// Financial records with no export is lock-in on the family's own data. This is
// deliberately the plainest possible CSV: one row per movement, no pivots, no
// formatting — something a spreadsheet, an accountant, or a future migration
// can all read without this app existing.
//
// Session-only (no bearer): this is a human pressing "export" in a browser.
// An agent that wants the data already has /api/finanzas.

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
  const source = searchParams.get('source')

  // Same period resolution as /api/finanzas (PRP 23), so a CSV exported from a
  // screen contains exactly the rows that were ON that screen. An export that
  // quietly ignores the period or the account filter produces a file the user
  // has no way to reconcile against what they were looking at.
  const todayISO = new Date().toLocaleDateString('en-CA', { timeZone: FINANCE_TZ })
  const period = resolvePeriod(
    {
      range: searchParams.get('range'),
      year: searchParams.get('year'),
      month: searchParams.get('month'),
      from: searchParams.get('from'),
      to: searchParams.get('to'),
    },
    todayISO,
  )
  const accountsParam = searchParams.get('accounts')?.trim()
  const accountFilter = accountsParam
    ? new Set(accountsParam.split(',').map((s) => s.trim()).filter(Boolean))
    : null

  const service = createServiceClient()
  const [{ data: rows, error }, { data: accountRows }] = await Promise.all([
    service
      .from('finance_movements')
      .select('*')
      .gte('date', period.from)
      .lte('date', period.to)
      .order('date', { ascending: false }),
    service.from('finance_accounts').select('id, name, kind, currency'),
  ])
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const accounts = (accountRows ?? []) as FinanceAccount[]
  const nameById = new Map(accounts.map((a) => [a.id, a.name]))
  let movements = (rows ?? []) as FinanceMovement[]
  if (source === 'imported') movements = movements.filter((m) => m.source_document_id)
  if (source === 'captured') movements = movements.filter((m) => !m.source_document_id)
  // Either side, matching the aggregates: a card payment lives on the checking
  // account with the card as counterparty.
  if (accountFilter) {
    movements = movements.filter(
      (m) => accountFilter.has(m.account_id)
        || (!!m.counter_account_id && accountFilter.has(m.counter_account_id)),
    )
  }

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
      // El nombre del archivo lleva la VENTANA real, no la etiqueta del rango:
      // dos exports de "2026" hechos en meses distintos cubren periodos
      // distintos, y con el mismo nombre uno pisaría al otro en Descargas.
      'content-disposition': `attachment; filename="movimientos-${period.from}_${period.to}${source ? `-${source}` : ''}.csv"`,
      'cache-control': 'no-store',
    },
  })
}
