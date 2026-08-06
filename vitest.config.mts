import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

// agent-blueprint-hiring-flow epic — first test runner this app has had.
// Scope deliberately narrow: pure-logic unit tests only (Node environment,
// no jsdom/React Testing Library). Component/browser behavior stays a manual
// + typecheck/build verification step, same standing gap every autonomy epic
// before this one has flagged — this is QA for the new business logic
// (slugging, dedup, coverage-status mapping), not a UI test harness.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
