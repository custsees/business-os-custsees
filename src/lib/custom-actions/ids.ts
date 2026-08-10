const identifier = /^[a-z][a-z0-9_]{0,59}$/

export function isCustomActionId(value: string): boolean {
  return identifier.test(value)
}

export function actionIdFromName(name: string): string {
  const id = name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60)
  return /^[a-z]/.test(id) ? id : `action_${id || 'outcome'}`
}

export function nextAvailableActionId(name: string, reserved: ReadonlySet<string>): string {
  const base = actionIdFromName(name)
  if (!reserved.has(base)) return base
  for (let suffix = 2; suffix < 10_000; suffix += 1) {
    const candidate = `${base.slice(0, 60 - String(suffix).length - 1)}_${suffix}`
    if (!reserved.has(candidate)) return candidate
  }
  throw new Error('reserved_id_collision')
}
