import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BUSINESS_OS_TOOL_IDS, TOOL_CATEGORIES } from '../src/agent/tools/index.js'

test('TOOL_CATEGORIES: exactly partitions BUSINESS_OS_TOOL_IDS without orphans or duplicates', () => {
  const categorizedTools = TOOL_CATEGORIES.flatMap((c) => c.tools)

  // 1. Same count
  assert.equal(
    categorizedTools.length,
    BUSINESS_OS_TOOL_IDS.length,
    `Count mismatch: ${categorizedTools.length} categorized tools vs ${BUSINESS_OS_TOOL_IDS.length} BUSINESS_OS_TOOL_IDS`,
  )

  // 2. No duplicates across categories
  const seen = new Set<string>()
  for (const toolId of categorizedTools) {
    assert.ok(!seen.has(toolId), `Tool '${toolId}' is duplicated across categories`)
    seen.add(toolId)
  }

  // 3. Every BUSINESS_OS_TOOL_ID is categorized
  for (const toolId of BUSINESS_OS_TOOL_IDS) {
    assert.ok(seen.has(toolId), `Tool '${toolId}' in BUSINESS_OS_TOOL_IDS is missing from TOOL_CATEGORIES`)
  }
})
