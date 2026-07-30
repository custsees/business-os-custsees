import { route, json } from '../server.js'
import { config } from '../../config.js'

/**
 * Capabilities' Credentials tab (PRP 25): the app can't read the daemon's own
 * env (two processes, possibly two machines — DEPLOY.md), so it asks here.
 *
 * Returns ONLY booleans — never a value, never a prefix. The names
 * themselves aren't secret (they're all in daemon/.env.example, versioned);
 * the values are, and this route never touches them beyond `.length > 0`.
 */
export function registerCredentialsRoutes(): void {
  route('GET', '/credentials/status', (_req, res) => {
    json(res, 200, {
      ANTHROPIC_API_KEY: !!config.ANTHROPIC_API_KEY,
      TELEGRAM_BOT_TOKEN: !!config.TELEGRAM_BOT_TOKEN,
      TELEGRAM_ALLOWED_USER_IDS: !!config.TELEGRAM_ALLOWED_USER_IDS,
      GROQ_API_KEY: !!config.GROQ_API_KEY,
      ELEVENLABS_API_KEY: !!config.ELEVENLABS_API_KEY,
    })
  })
}
