import 'server-only'

/**
 * Side-effect import point: every registered provider adapter, imported once
 * so `registerMcpProvider()` runs before any route reads the registry.
 * A future provider (Dapta, PRP 02) adds one more import line here — nothing
 * else needs to change to make it visible to the generic catalog/registry.
 */
import './composio'
import './dapta'
