import { test } from 'node:test'
import assert from 'node:assert/strict'
import { toTelegramChunks } from '../src/channels/telegram/format.js'

test('markdown básico → HTML de Telegram', () => {
  const [html] = toTelegramChunks('Hola **mundo** y `código`')
  assert.match(html, /<b>mundo<\/b>/)
  assert.match(html, /<code>código<\/code>/)
})

test('bloque de código se envuelve en <pre> y escapa HTML', () => {
  const [html] = toTelegramChunks('```\nif a < b && c > d\n```')
  assert.match(html, /<pre>/)
  assert.match(html, /a &lt; b &amp;&amp; c &gt; d/)
})

test('texto largo se parte en trozos ≤4096', () => {
  const long = 'línea de texto\n'.repeat(500) // ~7500 chars
  const chunks = toTelegramChunks(long)
  assert.ok(chunks.length >= 2, 'debe partirse en múltiples trozos')
  for (const c of chunks) assert.ok(c.length <= 4096, `trozo de ${c.length} excede 4096`)
})

test('texto corto = un solo trozo', () => {
  assert.equal(toTelegramChunks('corto').length, 1)
})
