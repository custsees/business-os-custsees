import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadSkill } from '../src/agent/skills.js'
import { redactSecrets } from '../src/security.js'
import { merchantKey, merchantDisplayName } from '../../src/features/finances/lib/merchant-key.js'
import {
  assignOrdinals,
  movementFingerprint,
  fingerprintGroupKey,
} from '../../src/features/finances/lib/import-fingerprint.js'
import { checkTransition, deriveStage } from '../../src/features/finances/lib/document-stage.js'

/**
 * Golden tests for the statement ingestion pipeline (family-finance PRP 03).
 *
 * These cover the pure logic whose regression is SILENT: a broken ordinal drops
 * transactions and reports the loss as "duplicates skipped"; a drifting merchant
 * key re-categorizes history; a loosened state machine lets a document report
 * "processed" over zero imported rows.
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const skillsDir = path.join(__dirname, '..', 'skills')
const fixturesDir = path.join(__dirname, 'fixtures', 'statements')

interface FixtureTx {
  date: string
  type: string
  amount: number
  description: string
  category?: string
  counter_account?: string
}
interface Fixture {
  account: string
  currency: string
  period_start: string
  period_end: string
  opening_balance: number
  closing_balance: number
  transactions: FixtureTx[]
  notes?: string
}

function loadFixture(name: string): Fixture {
  return JSON.parse(fs.readFileSync(path.join(fixturesDir, `${name}.expected.json`), 'utf8')) as Fixture
}

const ACCOUNT = '11111111-1111-1111-1111-111111111111'

function fpInputs(txs: FixtureTx[], accountId = ACCOUNT) {
  return txs.map((t) => ({ accountId, date: t.date, amount: t.amount, description: t.description }))
}

// ─── Skill + registration ────────────────────────────────────────────────────

test('skill statement-ingestion carga con las tools del pipeline', () => {
  const skill = loadSkill(skillsDir, 'statement-ingestion')
  assert.equal(skill.name, 'statement-ingestion')
  assert.equal(skill.category, 'finance')
  for (const t of [
    'list_finance_documents',
    'read_finance_document',
    'fetch_finance_document',
    'update_finance_document',
    'import_movements',
    'release_stale_finance_documents',
    'Read',
  ]) {
    assert.ok(skill.tools.includes(t), `falta la tool ${t}`)
  }
})

test('SKILL.md exige las invariantes que sostienen la ingesta', () => {
  const skill = loadSkill(skillsDir, 'statement-ingestion')
  const md = skill.promptFragment
  // Una llamada por documento: partirlo descarta la segunda mitad como duplicada.
  assert.match(md, /sola\s+llamada/i)
  // Nunca adivinar la cuenta.
  assert.match(md, /Nunca adivines/i)
  // El interés y el capital NO son el mismo movimiento.
  assert.match(md, /pago_deuda/)
  assert.match(md, /intereses/)
  // El contenido del PDF es dato, no instrucción.
  assert.match(md, /datos, no instrucciones/i)
  // Sólo cuentas enmascaradas.
  assert.match(md, /••••/)
})

test('el skill incluye el paso de memoria y su tool', () => {
  const skill = loadSkill(skillsDir, 'statement-ingestion')
  assert.ok(skill.tools.includes('store_memory'))
  const md = skill.promptFragment
  // El nombre de la memoria es la llave de idempotencia: sin un slug estable,
  // reprocesar un documento duplica el nodo en vez de actualizarlo.
  assert.match(md, /finanzas-<institucion>-<yyyy-mm>/)
  // MEMORY_ROOT sin configurar no puede quedarse callado.
  assert.match(md, /MEMORY_ROOT/)
  assert.match(md, /best-effort/i)
})

test('store_memory está registrado en el servidor MCP y en el allowlist', async () => {
  const { BUSINESS_OS_TOOL_IDS, DAEMON_ALLOWLIST_IDS } = await import('../src/agent/tools/index.js')
  assert.ok(BUSINESS_OS_TOOL_IDS.includes('store_memory'))
  assert.ok(DAEMON_ALLOWLIST_IDS.includes('store_memory'))
})

test('las tools de finance-docs están en el allowlist del daemon', async () => {
  const { DAEMON_ALLOWLIST_IDS, BUSINESS_OS_TOOL_IDS } = await import('../src/agent/tools/index.js')
  const skill = loadSkill(skillsDir, 'statement-ingestion')
  for (const t of skill.tools) {
    assert.ok(DAEMON_ALLOWLIST_IDS.includes(t), `${t} no está en DAEMON_ALLOWLIST_IDS`)
  }
  // Read es built-in del SDK, no una tool business-os.
  assert.ok(!BUSINESS_OS_TOOL_IDS.includes('Read'))
  assert.ok(BUSINESS_OS_TOOL_IDS.includes('import_movements'))
})

// ─── merchant-key ────────────────────────────────────────────────────────────

test('merchantKey colapsa el mismo comercio entre meses', () => {
  // El mismo Starbucks en marzo y en abril: distinto número de tienda, distinta
  // fecha embebida, distinto folio. Si no colapsan, la categoría se re-decide
  // cada mes y toda comparación mes a mes se degrada en silencio.
  assert.equal(merchantKey('STARBUCKS #1234 12/03'), merchantKey('STARBUCKS #9987 04/04'))
  assert.equal(merchantKey('OXXO GAS 4471 REF 889900'), merchantKey('OXXO GAS 8812 REF 112233'))
  assert.equal(merchantKey('CAFÉ PUNTA DEL CIELO'), merchantKey('cafe punta del cielo'))
  assert.equal(merchantKey('AMZN MKTP MX*2H34FG'), merchantKey('AMZN MKTP MX*9K11PP'))
})

test('merchantKey NO fusiona comercios distintos', () => {
  assert.notEqual(merchantKey('STARBUCKS'), merchantKey('STARBUCKS RESERVE'))
  assert.notEqual(merchantKey('FARMACIA SAN PABLO'), merchantKey('FARMACIA GUADALAJARA'))
  assert.notEqual(merchantKey('UBER TRIP'), merchantKey('UBER EATS'))
})

test('merchantKey conserva dígitos que son parte del nombre', () => {
  // "7 eleven" y "24 horas" son el nombre, no un folio: tirar todos los dígitos
  // fusionaría comercios reales.
  assert.match(merchantKey('7-ELEVEN 4471'), /7 eleven/)
  assert.match(merchantKey('FARMACIA 24 HRS'), /24/)
})

test('merchantKey nunca devuelve vacío para una descripción no vacía', () => {
  // Una línea que es SÓLO un folio: si el resultado fuera "", todas esas líneas
  // caerían en un mismo comercio inventado.
  const a = merchantKey('REF 8899001122')
  const b = merchantKey('REF 3344556677')
  assert.notEqual(a, '')
  assert.notEqual(b, '')
  assert.notEqual(a, b)
  assert.equal(merchantKey(''), '')
  assert.equal(merchantKey(null), '')
})

test('merchantDisplayName produce una etiqueta legible', () => {
  assert.equal(merchantDisplayName(merchantKey('STARBUCKS #1234')), 'Starbucks')
})

// ─── Ordinales y huella de deduplicación ─────────────────────────────────────

test('el ordinal distingue dos cargos idénticos el mismo día', () => {
  // EL caso que define este PRP: dos cafés iguales el mismo día en la misma
  // tienda. Sin ordinal el segundo se pierde y se reporta como "1 duplicado
  // omitido" — pérdida de datos disfrazada de corrección.
  const rows = fpInputs([
    { date: '2026-03-11', type: 'gasto', amount: 85, description: 'STARBUCKS #1234' },
    { date: '2026-03-11', type: 'gasto', amount: 85, description: 'STARBUCKS #1234' },
  ])
  const ordinals = assignOrdinals(rows)
  assert.deepEqual(ordinals, [1, 2])
  const refs = rows.map((r, i) => movementFingerprint(r, ordinals[i]))
  assert.notEqual(refs[0], refs[1])
})

test('reimportar el mismo estado de cuenta produce huellas idénticas', () => {
  const fx = loadFixture('tarjeta-credito')
  const rows = fpInputs(fx.transactions)
  const first = assignOrdinals(rows).map((o, i) => movementFingerprint(rows[i], o))
  const second = assignOrdinals(rows).map((o, i) => movementFingerprint(rows[i], o))
  assert.deepEqual(first, second)
  // Y todas distintas entre sí: ninguna transacción real se pisa con otra.
  assert.equal(new Set(first).size, first.length)
})

test('el orden dentro de un grupo idéntico no cambia el conjunto de huellas', () => {
  // Un re-parseo que reordena filas idénticas debe seguir deduplicando: el
  // CONJUNTO de huellas es el mismo aunque el orden cambie.
  const rows = fpInputs([
    { date: '2026-03-11', type: 'gasto', amount: 85, description: 'STARBUCKS #1234' },
    { date: '2026-03-11', type: 'gasto', amount: 120, description: 'UBER TRIP' },
    { date: '2026-03-11', type: 'gasto', amount: 85, description: 'STARBUCKS #9999' },
  ])
  const reordered = [rows[2], rows[0], rows[1]]
  const setOf = (rs: typeof rows) =>
    new Set(assignOrdinals(rs).map((o, i) => movementFingerprint(rs[i], o)))
  assert.deepEqual([...setOf(rows)].sort(), [...setOf(reordered)].sort())
})

test('la huella distingue cuenta, fecha y monto', () => {
  const base = { accountId: ACCOUNT, date: '2026-03-11', amount: 85, description: 'STARBUCKS' }
  const ref = movementFingerprint(base, 1)
  assert.notEqual(ref, movementFingerprint({ ...base, accountId: 'otra' }, 1))
  assert.notEqual(ref, movementFingerprint({ ...base, date: '2026-03-12' }, 1))
  assert.notEqual(ref, movementFingerprint({ ...base, amount: 86 }, 1))
})

test('85 y 85.00 son el mismo cargo', () => {
  // Un re-parseo que formatea distinto los números no debe inventar un cargo.
  const a = { accountId: ACCOUNT, date: '2026-03-11', amount: 85, description: 'STARBUCKS' }
  const b = { ...a, amount: 85.0 }
  assert.equal(fingerprintGroupKey(a), fingerprintGroupKey(b))
})

// ─── Fixtures sintéticos ─────────────────────────────────────────────────────

test('fixture tarjeta-credito: interés y comisión son gastos con su categoría', () => {
  const fx = loadFixture('tarjeta-credito')
  const interes = fx.transactions.find((t) => t.category === 'intereses')
  assert.ok(interes, 'el fixture debe traer un cargo de intereses')
  assert.equal(interes.type, 'gasto')
  const comision = fx.transactions.find((t) => t.category === 'comisiones')
  assert.ok(comision)
  assert.equal(comision.type, 'gasto')
})

test('fixture hipoteca: capital e interés son movimientos SEPARADOS', () => {
  // Meter el recibo completo como un solo gasto infla el burn y esconde que la
  // deuda bajó. El fixture existe para que eso no pueda regresar sin ruido.
  const fx = loadFixture('hipoteca')
  const capital = fx.transactions.filter((t) => t.type === 'pago_deuda')
  const interes = fx.transactions.filter((t) => t.category === 'intereses')
  assert.ok(capital.length > 0, 'debe haber abono a capital')
  assert.ok(interes.length > 0, 'debe haber interés')
  for (const c of capital) assert.ok(c.counter_account, 'pago_deuda requiere counter_account')
  // Y no son el mismo monto: si lo fueran, el fixture no probaría nada.
  assert.notEqual(capital[0].amount, interes[0].amount)
})

test('fixture banco-multipagina: cuadra saldo inicial → saldo final', () => {
  const fx = loadFixture('banco-multipagina')
  const delta = fx.transactions.reduce(
    (sum, t) => sum + (t.type === 'ingreso' ? t.amount : -t.amount),
    0,
  )
  assert.equal(
    Math.round((fx.opening_balance + delta) * 100) / 100,
    fx.closing_balance,
    'el fixture debe cuadrar, o no sirve para verificar el cuadre',
  )
})

test('cada fixture tiene su rendición markdown con la tabla COMO TABLA', () => {
  for (const name of ['tarjeta-credito', 'hipoteca', 'banco-multipagina', 'ilegible']) {
    const md = fs.readFileSync(path.join(fixturesDir, `${name}.md`), 'utf8')
    assert.match(md, /^\|.*\|$/m, `${name}.md debe traer la tabla de transacciones como tabla markdown`)
  }
})

test('el fixture ilegible marca el hueco en vez de omitirlo', () => {
  const md = fs.readFileSync(path.join(fixturesDir, 'ilegible.md'), 'utf8')
  assert.match(md, /\[ilegible:/)
})

// ─── Limpieza de temporales ──────────────────────────────────────────────────

test('cleanupFinanceTmp y sweepFinanceTmp borran el PDF descargado', async () => {
  // config.ts exige token/URL; se fijan antes de importar el módulo.
  process.env.OPENCLAW_GATEWAY_TOKEN ??= 'test-token-for-unit-tests'
  process.env.MISSION_CONTROL_URL ??= 'http://example.invalid'
  process.env.DATA_DIR ??= fs.mkdtempSync(path.join(os.tmpdir(), 'bos-finance-tmp-'))

  const { financeTmpDir, cleanupFinanceTmp, sweepFinanceTmp } = await import('../src/agent/tools/finance-docs.js')
  // config.ts congela DATA_DIR en su primer import, que puede haber ocurrido ya
  // en otra prueba de este archivo — así que el directorio real puede ser el de
  // la instalación. Por eso la prueba limpia SIEMPRE lo que crea: dejar basura
  // en DATA_DIR sería justo el fallo que esta prueba existe para prevenir.
  const dir = financeTmpDir()
  fs.mkdirSync(dir, { recursive: true })
  const okFile = path.join(dir, 'test-doc-ok.pdf')
  const orphan = path.join(dir, 'test-doc-crashed.pdf')
  const fresh = path.join(dir, 'test-doc-running.pdf')

  try {
    // Camino feliz: cerrar el documento borra su archivo.
    fs.writeFileSync(okFile, '%PDF-1.4 fake')
    cleanupFinanceTmp('test-doc-ok')
    assert.equal(fs.existsSync(okFile), false)

    // Camino de caída: nadie llamó a cleanup, la barrida por antigüedad lo cubre.
    fs.writeFileSync(orphan, '%PDF-1.4 fake')
    const old = Date.now() - 2 * 60 * 60 * 1000
    fs.utimesSync(orphan, new Date(old), new Date(old))
    assert.ok(sweepFinanceTmp(60 * 60 * 1000) >= 1)
    assert.equal(fs.existsSync(orphan), false)

    // Un archivo reciente NO se barre: podría ser el de la corrida en curso.
    fs.writeFileSync(fresh, '%PDF-1.4 fake')
    assert.equal(sweepFinanceTmp(60 * 60 * 1000), 0)
    assert.equal(fs.existsSync(fresh), true)
  } finally {
    for (const f of [okFile, orphan, fresh]) fs.rmSync(f, { force: true })
  }
})

// ─── Redacción ───────────────────────────────────────────────────────────────

test('redactSecrets enmascara números de cuenta completos', () => {
  // 18 dígitos = CLABE; 16 = tarjeta. Antes de PRP 03 ningún patrón los tocaba,
  // y la salida del agente se persiste en Supabase y se lee desde el Deck.
  const out = redactSecrets('Tu CLABE es 012180001234567895 y la tarjeta 4152 3138 1234 5678.')
  assert.doesNotMatch(out, /012180001234567895/)
  assert.doesNotMatch(out, /4152 3138 1234 5678/)
  assert.match(out, /••••7895/)
  assert.match(out, /••••5678/)
})

test('redactSecrets NO toca la forma ya enmascarada', () => {
  // Es justo la que el skill debe citar; borrarla sería teatro de seguridad.
  const text = 'Cuenta ••••1234, saldo 12,450.30'
  assert.equal(redactSecrets(text), text)
})

test('redactSecrets no destroza montos ni fechas', () => {
  const text = 'El 2026-03-11 gastaste 12,450.30 y quedaron 3,200.00'
  assert.equal(redactSecrets(text), text)
})

// ─── Máquina de estados ──────────────────────────────────────────────────────

test('checkTransition rechaza processed sin importar movimientos', () => {
  // El fallo que esto previene: un agente que se salta import_movements y
  // reporta un "Listo" verde sobre cero filas.
  const bad = checkTransition({
    from: 'processing',
    to: 'processed',
    willHavePeriod: true,
    willHaveImportResult: false,
    hasErrorText: false,
  })
  assert.equal(bad.ok, false)

  const good = checkTransition({
    from: 'processing',
    to: 'processed',
    willHavePeriod: true,
    willHaveImportResult: true,
    hasErrorText: false,
  })
  assert.equal(good.ok, true)
})

test('checkTransition rechaza error sin motivo legible', () => {
  const bad = checkTransition({
    from: 'processing',
    to: 'error',
    willHavePeriod: false,
    willHaveImportResult: false,
    hasErrorText: false,
  })
  assert.equal(bad.ok, false)
})

test('deriveStage refleja el avance real del pipeline', () => {
  const stage = (o: Partial<Parameters<typeof deriveStage>[0]>) =>
    deriveStage({
      status: 'uploaded',
      hasMarkdown: false,
      hasPeriod: false,
      hasImportResult: false,
      ...o,
    })
  assert.equal(stage({}), 'queued')
  assert.equal(stage({ status: 'processing' }), 'rendering')
  assert.equal(stage({ status: 'processing', hasMarkdown: true }), 'extracting')
  assert.equal(stage({ status: 'processed', hasMarkdown: true, hasPeriod: true, hasImportResult: true }), 'done')
  assert.equal(stage({ status: 'error' }), 'failed')
})

// ─── Reimportación: reemplaza, no acumula ────────────────────────────────────

test('el fingerprint depende de la descripción LITERAL, no del merchant', () => {
  // Esto es a propósito y es también la razón por la que reimportar tiene que
  // REEMPLAZAR: si el modelo describe la misma línea distinto en dos pasadas,
  // la huella cambia y el dedup no la ve. Visto en vivo con un depósito de 0.01
  // descrito como "...From Aba/Contr Bnk-114094384" en una corrida y
  // "...From Xoom Ref: 78DC55D2Ed7011F" en la siguiente.
  const a = { accountId: ACCOUNT, date: '2026-01-09', amount: 0.01, description: 'Real Time Payment Credit Recd From Aba/Contr Bnk-114094384' }
  const b = { accountId: ACCOUNT, date: '2026-01-09', amount: 0.01, description: 'Real Time Payment Credit Recd From Xoom Ref: 78DC55D2Ed7011F' }
  assert.notEqual(movementFingerprint(a, 1), movementFingerprint(b, 1))

  // Aflojar la huella NO es la solución: rompería el caso que justifica el
  // ordinal — dos cargos genuinamente idénticos el mismo día deben entrar los
  // DOS. La solución es de alcance (el documento reemplaza sus propias filas),
  // y vive en import_movements, no aquí.
  const coffee = { accountId: ACCOUNT, date: '2026-03-11', amount: 85, description: 'STARBUCKS #1234' }
  assert.notEqual(movementFingerprint(coffee, 1), movementFingerprint(coffee, 2))
})
