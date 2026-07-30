import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  resolvePeriod, periodCoverage, coverageRatio, addDays, spanDays,
  PARTIAL_BAR_THRESHOLD,
} from '../../src/features/finances/lib/period.js'

/**
 * Pure-logic tests for PRP 23's period model.
 *
 * Every case here is a way to produce a PLAUSIBLE WRONG NUMBER rather than an
 * error: a burn rate divided by a year that hasn't happened, a "vs. last year"
 * that silently means something else, or 15 days of data drawn as a full year
 * next to a real one.
 */

const TODAY = '2026-07-27'

// ─── Rolling windows keep working exactly as before ─────────────────────────

test('30d rodante: hoy inclusive, 30 dias, ventana previa contigua', () => {
  const p = resolvePeriod({ range: '30d' }, TODAY)
  assert.equal(p.kind, 'rolling')
  assert.equal(p.to, TODAY)
  assert.equal(p.days, 30)
  assert.equal(p.from, '2026-06-28')
  assert.equal(spanDays(p.from, p.to), 30)
  // La ventana previa termina justo antes y mide lo mismo.
  assert.equal(p.prev_to, '2026-06-27')
  assert.equal(spanDays(p.prev_from, p.prev_to), 30)
})

test('un range desconocido cae a 30d en vez de reventar', () => {
  // Esto alimenta TODA la pagina: un query param con typo debe mostrar la
  // pagina por defecto, no un 400.
  assert.equal(resolvePeriod({ range: 'ayer' }, TODAY).range, '30d')
  assert.equal(resolvePeriod({}, TODAY).range, '30d')
})

// ─── Año calendario ─────────────────────────────────────────────────────────

test('año en curso: se recorta a hoy y reporta el año nominal aparte', () => {
  const p = resolvePeriod({ year: '2026' }, TODAY)
  assert.equal(p.kind, 'year')
  assert.equal(p.from, '2026-01-01')
  assert.equal(p.to, TODAY, 'no puede terminar el 31 de diciembre: no ha pasado')
  assert.equal(p.days, 208)
  assert.equal(p.nominal_to, '2026-12-31')
  assert.equal(p.nominal_days, 365)
  // El burn mensual se divide entre `days`, no entre `nominal_days`. Si se
  // usara el nominal, el gasto de 7 meses se repartiria entre 12 y el burn
  // saldria ~43% mas bajo — una cifra creible y falsa.
  assert.ok(p.days < p.nominal_days)
})

test('un año pasado NO se recorta', () => {
  const p = resolvePeriod({ year: '2025' }, TODAY)
  assert.equal(p.to, '2025-12-31')
  assert.equal(p.days, 365)
  assert.equal(p.days, p.nominal_days)
})

test('el periodo previo de un año es el AÑO anterior, no los 365 dias previos', () => {
  // 2024 es bisiesto: "los 365 dias antes del 1-ene-2026" empieza el 2 de
  // enero de 2025, no el 1. Etiquetar eso como "vs. 2025" es mentir en un
  // lugar donde nadie puede verlo.
  const p = resolvePeriod({ year: '2026' }, TODAY)
  assert.equal(p.prev_from, '2025-01-01')
  assert.equal(p.prev_to, '2025-12-31')
})

test('un año bisiesto mide 366 dias', () => {
  const p = resolvePeriod({ year: '2024' }, TODAY)
  assert.equal(p.nominal_days, 366)
})

// ─── Mes calendario ─────────────────────────────────────────────────────────

test('mes en curso: recortado a hoy, nominal completo', () => {
  const p = resolvePeriod({ year: '2026', month: '7' }, TODAY)
  assert.equal(p.kind, 'month')
  assert.equal(p.from, '2026-07-01')
  assert.equal(p.to, TODAY)
  assert.equal(p.days, 27)
  assert.equal(p.nominal_to, '2026-07-31')
  assert.equal(p.nominal_days, 31)
})

test('el mes previo cruza el año correctamente', () => {
  const p = resolvePeriod({ year: '2026', month: '1' }, TODAY)
  assert.equal(p.prev_from, '2025-12-01')
  assert.equal(p.prev_to, '2025-12-31')
})

test('febrero bisiesto: 29 dias, y el previo es enero completo', () => {
  const p = resolvePeriod({ year: '2024', month: '2' }, TODAY)
  assert.equal(p.nominal_to, '2024-02-29')
  assert.equal(p.nominal_days, 29)
  assert.equal(p.prev_to, '2024-01-31')
})

test('un mes fuera de rango no se interpreta como mes', () => {
  // month=13 debe degradar al año, no producir un mes inventado.
  assert.equal(resolvePeriod({ year: '2026', month: '13' }, TODAY).kind, 'year')
  assert.equal(resolvePeriod({ year: '2026', month: '0' }, TODAY).kind, 'year')
})

// ─── Ventana personalizada ──────────────────────────────────────────────────

test('custom: se respeta y se recorta a hoy', () => {
  const p = resolvePeriod({ from: '2026-01-01', to: '2026-12-31' }, TODAY)
  assert.equal(p.kind, 'custom')
  assert.equal(p.to, TODAY)
  assert.equal(p.nominal_to, '2026-12-31')
})

test('custom invertido o con fecha imposible cae al default', () => {
  assert.equal(resolvePeriod({ from: '2026-05-01', to: '2026-04-01' }, TODAY).kind, 'rolling')
  // 31 de febrero: Date.UTC lo rueda al 2 o 3 de marzo en silencio.
  assert.equal(resolvePeriod({ from: '2026-02-31', to: '2026-03-31' }, TODAY).kind, 'rolling')
  assert.equal(resolvePeriod({ from: 'ayer', to: 'hoy' }, TODAY).kind, 'rolling')
})

test('la ventana previa de un custom mide lo NOMINAL, no lo recortado', () => {
  // Un enero-a-diciembre a medio correr se compara contra un año completo
  // anterior, no contra los 208 dias previos.
  const p = resolvePeriod({ from: '2026-01-01', to: '2026-12-31' }, TODAY)
  assert.equal(p.prev_to, '2025-12-31')
  assert.equal(spanDays(p.prev_from, p.prev_to), 365)
})

// ─── Cobertura ──────────────────────────────────────────────────────────────

test('2025 con el ledger empezando el 16 de diciembre: 16 dias de 365', () => {
  // El caso real de esta instalacion. Sin esto, la barra de 2025 ($28.71) se
  // dibuja junto a la de 2026 ($3,184) y se lee como un aumento de 110x.
  const p = resolvePeriod({ year: '2025' }, TODAY)
  const c = periodCoverage(p, '2025-12-16')
  assert.equal(c.covered_from, '2025-12-16')
  assert.equal(c.covered_to, '2025-12-31')
  assert.equal(c.covered_days, 16)
  assert.equal(c.period_days, 365)
  assert.equal(c.partial, true)
  assert.ok(coverageRatio(c) < PARTIAL_BAR_THRESHOLD, 'debe dibujarse como parcial')
})

test('un periodo enteramente anterior al ledger tiene 0 dias cubiertos, no negativos', () => {
  // covered_from > covered_to. Restar sin mas daria -x, y un ratio negativo
  // pasaria el umbral de "parcial" y se dibujaria como completo.
  const p = resolvePeriod({ year: '2020' }, TODAY)
  const c = periodCoverage(p, '2025-12-16')
  assert.equal(c.covered_days, 0)
  assert.equal(c.partial, true)
  assert.equal(coverageRatio(c), 0)
})

test('un año completo dentro del ledger no es parcial', () => {
  const p = resolvePeriod({ year: '2025' }, '2026-07-27')
  const c = periodCoverage(p, '2020-01-01')
  assert.equal(c.covered_days, 365)
  assert.equal(c.partial, false)
  assert.equal(coverageRatio(c), 1)
})

test('el año en curso siempre es parcial aunque el ledger lo cubra desde el dia 1', () => {
  const p = resolvePeriod({ year: '2026' }, TODAY)
  const c = periodCoverage(p, '2026-01-01')
  assert.equal(c.partial, true, 'julio no es diciembre')
  assert.equal(c.covered_days, 208)
})

test('ledger vacio: la cobertura no explota', () => {
  const p = resolvePeriod({ year: '2026' }, TODAY)
  const c = periodCoverage(p, null)
  assert.equal(c.first_movement, null)
  assert.equal(c.covered_from, '2026-01-01')
  assert.equal(c.covered_days, 208)
})

// ─── Aritmetica de fechas ───────────────────────────────────────────────────

test('addDays cruza fin de mes y fin de año sin usar new Date(y, m, d)', () => {
  assert.equal(addDays('2026-01-31', 1), '2026-02-01')
  assert.equal(addDays('2026-03-01', -1), '2026-02-28')
  assert.equal(addDays('2024-03-01', -1), '2024-02-29')
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
})

test('spanDays es inclusivo', () => {
  assert.equal(spanDays('2026-01-01', '2026-01-01'), 1)
  assert.equal(spanDays('2026-01-01', '2026-01-31'), 31)
})
