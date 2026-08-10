const exactToken = /^\{\{([a-z][a-z0-9_]*)\}\}$/
const token = /\{\{([a-z][a-z0-9_]*)\}\}/g

function visit(value: unknown, declared: ReadonlySet<string>, errors: string[]): void {
  if (typeof value === 'string') {
    for (const match of value.matchAll(token)) if (!declared.has(match[1])) errors.push(`undeclared_token:${match[1]}`)
    return
  }
  if (Array.isArray(value)) {
    value.forEach((item) => visit(item, declared, errors))
    return
  }
  if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      if (token.test(key)) errors.push('tokenized_object_key')
      token.lastIndex = 0
      visit(item, declared, errors)
    }
  }
}

export function validateTemplate(template: unknown, declared: ReadonlySet<string>): string[] {
  const errors: string[] = []
  visit(template, declared, errors)
  return [...new Set(errors)]
}

function renderValue(value: unknown, args: Record<string, string | number | boolean>): unknown {
  if (typeof value === 'string') {
    const whole = value.match(exactToken)
    if (whole) {
      const arg = args[whole[1]]
      if (arg === undefined) throw new Error(`missing_token:${whole[1]}`)
      return arg
    }
    return value.replace(token, (_, name: string) => {
      const arg = args[name]
      if (arg === undefined) throw new Error(`missing_token:${name}`)
      if (typeof arg !== 'string') throw new Error('invalid_embedded_token')
      return arg
    })
  }
  if (Array.isArray(value)) return value.map((item) => renderValue(item, args))
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, renderValue(item, args)]))
  return value
}

export function renderTemplate<T>(template: T, args: Record<string, string | number | boolean>): T {
  return renderValue(template, args) as T
}
