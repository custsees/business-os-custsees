import { z } from 'zod'
import { tool } from '@anthropic-ai/claude-agent-sdk'
import { mcFetch } from '../../mc/client.js'

/**
 * Thin trigger for the daily MCP connection health check (dapta-mcp-
 * integration PRP 05) — the daemon has no Supabase credential and no MCP
 * client of its own for this purpose, so it only tells the app to run the
 * actual probing (Dapta's validateDaptaKey, Composio's connected-account
 * status check) and drift discovery, both of which already live app-side
 * where the decrypted connection material is. Zero-argument by design: the
 * app iterates every active connection itself.
 */
export const checkMcpConnectionsHealthTool = tool(
  'check_mcp_connections_health',
  'Corre el chequeo diario de salud de las conexiones MCP (Dapta, Composio, cualquier provider activo): valida cada credencial, detecta drift en el catálogo de tools de Dapta, y desactiva una conexión tras fallas de credencial consecutivas. Úsala solo desde el cron programado, no en una conversación normal.',
  {},
  async () => {
    const res = await mcFetch<Record<string, unknown>>('/api/openclaw/mcp-connections/health-check', { method: 'POST' })
    return { content: [{ type: 'text', text: JSON.stringify(res.body) }] }
  },
  { annotations: { title: 'Chequeo de salud de conexiones MCP' } },
)

export const MCP_HEALTH_TOOL_ID = 'check_mcp_connections_health' as const
