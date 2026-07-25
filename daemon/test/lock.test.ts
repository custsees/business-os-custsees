import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { acquireSingleInstanceLock, isPidAlive } from '../src/lock.js'

// lock.ts no importa config.js — estos tests corren sin env del daemon.

function tmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'daemon-lock-'))
}
const lockPathOf = (dir: string) => path.join(dir, 'daemon.lock')

test('isPidAlive: el propio proceso está vivo; un pid imposible no', () => {
  assert.equal(isPidAlive(process.pid), true)
  assert.equal(isPidAlive(2_147_483_646), false) // pid enorme, casi seguro inexistente
  assert.equal(isPidAlive(0), false)
  assert.equal(isPidAlive(-1), false)
})

test('acquire: sobre un dir limpio toma el lock y escribe el lockfile con nuestro pid', () => {
  const dir = tmpDir()
  const res = acquireSingleInstanceLock(dir, { port: 3099 })
  assert.equal(res.ok, true)
  const written = JSON.parse(fs.readFileSync(lockPathOf(dir), 'utf8'))
  assert.equal(written.pid, process.pid)
  assert.equal(written.port, 3099)
})

test('acquire: un lock de un pid VIVO ajeno es rechazado con el holder', () => {
  const dir = tmpDir()
  // Simula otro proceso vivo escribiendo un lock con un pid vivo != el nuestro.
  // Usamos el pid del padre si difiere, o el propio +… no: escribimos un pid
  // que garantizamos "vivo" reutilizando process.pid pero forzando el chequeo
  // de "ajeno" con un pid distinto que igual está vivo: el del proceso padre.
  const alivePid = process.ppid && process.ppid !== process.pid ? process.ppid : process.pid
  fs.writeFileSync(lockPathOf(dir), JSON.stringify({ pid: alivePid, port: 3099, host: os.hostname(), startedAt: new Date().toISOString() }))
  // Si por lo que sea alivePid === process.pid, acquire lo trataría como propio
  // (ok). Solo afirmamos el rechazo cuando de verdad es un pid ajeno y vivo.
  if (alivePid !== process.pid) {
    const res = acquireSingleInstanceLock(dir, { port: 3100 })
    assert.equal(res.ok, false)
    if (!res.ok) assert.equal(res.holder.pid, alivePid)
  }
})

test('acquire: un lock STALE (pid muerto) se reclama', () => {
  const dir = tmpDir()
  fs.writeFileSync(lockPathOf(dir), JSON.stringify({ pid: 2_147_483_646, port: 3099, host: 'x', startedAt: 'old' }))
  const res = acquireSingleInstanceLock(dir, { port: 3099 })
  assert.equal(res.ok, true)
  const written = JSON.parse(fs.readFileSync(lockPathOf(dir), 'utf8'))
  assert.equal(written.pid, process.pid) // reclamado por nosotros
})

test('release: borra el lockfile solo si sigue siendo nuestro', () => {
  const dir = tmpDir()
  const res = acquireSingleInstanceLock(dir, { port: 3099 })
  assert.equal(res.ok, true)
  if (!res.ok) return
  res.release()
  assert.equal(fs.existsSync(lockPathOf(dir)), false)
  // release es idempotente (segunda llamada no truena)
  res.release()
})

test('release: NO borra un lock que otro reclamó tras un stale', () => {
  const dir = tmpDir()
  const res = acquireSingleInstanceLock(dir, { port: 3099 })
  assert.equal(res.ok, true)
  if (!res.ok) return
  // Otro proceso "reclama" el lock (sobrescribe con su pid).
  fs.writeFileSync(lockPathOf(dir), JSON.stringify({ pid: 999_999, port: 3200, host: 'other', startedAt: 'later' }))
  res.release()
  // El lock ajeno sigue intacto.
  assert.equal(fs.existsSync(lockPathOf(dir)), true)
  const still = JSON.parse(fs.readFileSync(lockPathOf(dir), 'utf8'))
  assert.equal(still.pid, 999_999)
})

test('acquire: lockfile corrupto se trata como libre (se reclama)', () => {
  const dir = tmpDir()
  fs.writeFileSync(lockPathOf(dir), 'no-es-json{{{')
  const res = acquireSingleInstanceLock(dir, { port: 3099 })
  assert.equal(res.ok, true)
})
