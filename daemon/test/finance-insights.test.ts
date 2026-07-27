import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  expandUpcoming, daysBetween, daysInMonth, committedWithin,
} from '../../src/features/finances/lib/upcoming.js'
import { amortize, addMonths } from '../../src/features/finances/lib/amortization.js'
import type { FinanceRecurring } from '../../src/features/finances/types/finances.js'

/**
 * Pure-logic tests for PRP 07's insights. Both files exist as code rather than
 * as model output for the same reason: the page and the agent have to quote the
 * SAME payoff date and the SAME committed total.
 */

function rec(over: Partial<FinanceRecurring>): FinanceRecurring {
  return {
    id: 'r1', name: 'Test', category: 'suscripciones', periodicity: 'mensual',
    charge_day: 1, charge_month: null, currency: 'MXN', amount: 100,
    account_id: null, is_active: true, notes: null,
    created_at: '', updated_at: '',
    ...over,
  }
}

// ─── Upcoming charges ───────────────────────────────────────────────────────

test('un cargo el día 31 NO se desborda al mes siguiente', () => {
  // El caso que rompe las implementaciones ingenuas: new Date(2026,3,31) es el
  // 1 de mayo. El cargo se movería de mes en silencio y el total a 30 días
  // saldría mal — un número plausible y equivocado.
  const charges = expandUpcoming([rec({ charge_day: 31, name: 'Renta' })], '2026-04-01', 45)
  const april = charges.filter((c) => c.date.startsWith('2026-04'))
  assert.equal(april.length, 1)
  assert.equal(april[0].date, '2026-04-30', 'abril tiene 30 días: se ancla al último')
  assert.equal(daysInMonth(2026, 4), 30)
  assert.equal(daysInMonth(2026, 2), 28)
  assert.equal(daysInMonth(2024, 2), 29, 'año bisiesto')
})

test('un cargo anual aparece EXACTAMENTE una vez en la ventana', () => {
  const seguro = rec({ periodicity: 'anual', charge_month: 4, charge_day: 3, name: 'Seguro auto', amount: 14200 })
  // Todavía no pasa este año.
  const before = expandUpcoming([seguro], '2026-03-01', 90)
  assert.equal(before.length, 1)
  assert.equal(before[0].date, '2026-04-03')
  // Ya pasó: la siguiente es la del año que viene, fuera de una ventana corta.
  const after = expandUpcoming([seguro], '2026-04-10', 90)
  assert.equal(after.length, 0)
  // Y sí aparece con una ventana que alcanza el próximo año.
  const nextYear = expandUpcoming([seguro], '2026-04-10', 400)
  assert.equal(nextYear.length, 1)
  assert.equal(nextYear[0].date, '2027-04-03')
})

test('hoy es EXCLUSIVO: lo que ya se cobró no es un compromiso', () => {
  const charges = expandUpcoming([rec({ charge_day: 15 })], '2026-04-15', 30)
  assert.ok(!charges.some((c) => c.date === '2026-04-15'), 'el cargo de hoy ya pasó')
  assert.equal(charges[0].date, '2026-05-15')
})

test('los inactivos no cuentan', () => {
  assert.equal(expandUpcoming([rec({ is_active: false })], '2026-04-01', 60).length, 0)
})

test('mensual dentro de 60 días da dos cargos, no tres', () => {
  const charges = expandUpcoming([rec({ charge_day: 10 })], '2026-04-01', 60)
  assert.deepEqual(charges.map((c) => c.date), ['2026-04-10', '2026-05-10'])
})

test('committedWithin suma sólo lo que cae dentro de la ventana', () => {
  const charges = expandUpcoming(
    [rec({ charge_day: 10, amount: 500 }), rec({ id: 'r2', charge_day: 25, amount: 300 })],
    '2026-04-01', 90,
  )
  const identity = (a: number) => a
  assert.equal(committedWithin(charges, '2026-04-01', 30, identity), 800)
  assert.equal(committedWithin(charges, '2026-04-01', 15, identity), 500)
})

test('daysBetween cruza fin de mes y de año', () => {
  assert.equal(daysBetween('2026-04-30', '2026-05-01'), 1)
  assert.equal(daysBetween('2026-12-31', '2027-01-01'), 1)
  assert.equal(daysBetween('2026-04-01', '2026-03-31'), -1)
})

// ─── Amortization ───────────────────────────────────────────────────────────

test('un pago que no cubre el interés se reporta como "nunca", no como 100 años', () => {
  // Saldo 100k al 24% anual = 2,000 de interés mensual. Pagando 1,500 el saldo
  // SUBE. Iterar hasta el tope diría "100 años", que es técnicamente acotado y
  // cuenta la historia equivocada: a este pago, nunca.
  const r = amortize({ balance: 100_000, annualRatePct: 24, payment: 1_500 })
  assert.equal(r.ok, false)
  if (!r.ok) assert.equal(r.reason, 'payment_too_small')
})

test('un préstamo normal se amortiza y el interés total es positivo y acotado', () => {
  const r = amortize({ balance: 100_000, annualRatePct: 12, payment: 2_224.44 })
  assert.equal(r.ok, true)
  if (r.ok) {
    // ~60 pagos a 12% sobre 100k: el interés total ronda los 33k.
    assert.ok(r.periods >= 58 && r.periods <= 62, `periodos=${r.periods}`)
    assert.ok(r.totalInterest > 30_000 && r.totalInterest < 36_000, `interes=${r.totalInterest}`)
    assert.ok(r.finalPayment <= 2_224.44 + 0.01, 'el último pago no excede al normal')
    assert.ok(r.totalPaid > 100_000)
  }
})

test('tasa cero: el plazo es saldo / pago, sin interés', () => {
  const r = amortize({ balance: 1_200, annualRatePct: 0, payment: 100 })
  assert.equal(r.ok, true)
  if (r.ok) {
    assert.equal(r.periods, 12)
    assert.equal(r.totalInterest, 0)
    assert.equal(r.totalPaid, 1_200)
  }
})

test('entradas inválidas se rechazan en vez de inventar una proyección', () => {
  for (const bad of [
    { balance: 0, annualRatePct: 10, payment: 100 },
    { balance: 1000, annualRatePct: 10, payment: 0 },
    { balance: 1000, annualRatePct: -1, payment: 100 },
  ]) {
    const r = amortize(bad)
    assert.equal(r.ok, false)
    if (!r.ok) assert.equal(r.reason, 'invalid_input')
  }
})

test('addMonths se ancla al último día del mes destino', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28')
  assert.equal(addMonths('2026-01-31', 3), '2026-04-30')
  assert.equal(addMonths('2026-12-15', 1), '2027-01-15')
  assert.equal(addMonths('2026-03-15', 24), '2028-03-15')
})
