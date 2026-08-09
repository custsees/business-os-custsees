import { test } from 'node:test'
import assert from 'node:assert/strict'

test('tools/index.js: imports cleanly without circular dependency errors', async () => {
  const toolsModule = await import('../src/agent/tools/index.js')
  assert.ok(toolsModule)
  assert.ok(Array.isArray(toolsModule.BUSINESS_OS_TOOL_IDS))
  assert.ok(toolsModule.BUSINESS_OS_TOOL_IDS.includes('create_skill'))
  assert.ok(toolsModule.BUSINESS_OS_TOOL_IDS.includes('create_cron'))
})
