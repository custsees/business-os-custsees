import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/**
 * Lock de instancia única POR INSTALACIÓN (PRP 17).
 *
 * El peligro real no es "dos procesos en el mismo puerto" — es dos SCHEDULERS
 * (+ dos canales de Telegram) sobre la misma instalación: mismo `crons.json`,
 * mismo token, entrega duplicada del mismo cron. Una instalación se identifica
 * por su `DATA_DIR` (donde viven el estado de crons y el mapa chatKey→session),
 * así que el lock vive ahí: distintos clones (multi-deploy, ver
 * docs/MULTI-DEPLOYMENT.md) tienen `DATA_DIR` propio y coexisten; dos procesos
 * del mismo clone chocan.
 *
 * Deliberadamente sin import de config.js — `dataDir` viene como parámetro, así
 * lock.test.ts corre sin OPENCLAW_GATEWAY_TOKEN ni red (mismo estilo que
 * skills.ts / registry-core.ts).
 */

export interface LockInfo {
  pid: number
  port: number
  host: string
  startedAt: string
}

export type AcquireResult =
  | { ok: true; release: () => void }
  | { ok: false; holder: LockInfo }

const LOCK_FILE = 'daemon.lock'

/**
 * ¿Sigue vivo el proceso `pid`? `process.kill(pid, 0)` no envía señal: solo
 * checa existencia/permiso. ESRCH ⇒ muerto; EPERM ⇒ vivo pero de otro usuario
 * (lo tratamos como vivo, conservador). Cualquier otro error ⇒ asumimos vivo
 * para no robar un lock legítimo.
 */
export function isPidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code
    if (code === 'ESRCH') return false
    return true
  }
}

function readLock(lockPath: string): LockInfo | null {
  try {
    const parsed = JSON.parse(fs.readFileSync(lockPath, 'utf8')) as Partial<LockInfo>
    if (typeof parsed.pid !== 'number') return null
    return {
      pid: parsed.pid,
      port: typeof parsed.port === 'number' ? parsed.port : 0,
      host: typeof parsed.host === 'string' ? parsed.host : '',
      startedAt: typeof parsed.startedAt === 'string' ? parsed.startedAt : '',
    }
  } catch {
    // Ausente o corrupto ⇒ tratable como "no hay lock" (lo reclamamos).
    return null
  }
}

function writeLock(lockPath: string, info: LockInfo): void {
  const tmp = `${lockPath}.${process.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(info, null, 2), 'utf8')
  try {
    fs.renameSync(tmp, lockPath)
  } catch {
    fs.copyFileSync(tmp, lockPath)
    try {
      fs.rmSync(tmp, { force: true })
    } catch {}
  }
}

/**
 * Toma el lock de esta instalación. Devuelve `{ ok:true, release }` si estaba
 * libre o su dueño previo ya murió (lock stale reclamado); `{ ok:false, holder }`
 * si otro proceso VIVO lo tiene. `release()` borra el lockfile solo si sigue
 * siendo NUESTRO (no pisa el de quien lo haya reclamado tras un stale).
 */
export function acquireSingleInstanceLock(dataDir: string, self: { port: number }): AcquireResult {
  fs.mkdirSync(dataDir, { recursive: true })
  const lockPath = path.join(dataDir, LOCK_FILE)

  const existing = readLock(lockPath)
  if (existing && existing.pid !== process.pid && isPidAlive(existing.pid)) {
    return { ok: false, holder: existing }
  }

  const info: LockInfo = {
    pid: process.pid,
    port: self.port,
    host: os.hostname(),
    startedAt: new Date().toISOString(),
  }
  writeLock(lockPath, info)

  let released = false
  const release = () => {
    if (released) return
    released = true
    try {
      const current = readLock(lockPath)
      if (current && current.pid === process.pid) fs.rmSync(lockPath, { force: true })
    } catch {
      // best-effort: si no se puede borrar, el próximo arranque lo ve stale.
    }
  }

  return { ok: true, release }
}
