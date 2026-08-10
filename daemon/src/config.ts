import dotenv from 'dotenv'
import path from 'node:path'
import fs from 'node:fs'

for (const dir of [process.cwd(), path.resolve(process.cwd(), '..')]) {
  const envLocal = path.join(dir, '.env.local')
  if (fs.existsSync(envLocal)) {
    dotenv.config({ path: envLocal })
  }
  const envMain = path.join(dir, '.env')
  if (fs.existsSync(envMain)) {
    dotenv.config({ path: envMain })
  }
}
import { z } from 'zod'
import { DEFAULT_MODEL } from './agent/models.js'

const envSchema = z.object({
  PORT: z.coerce.number().default(3099),
  OPENCLAW_GATEWAY_TOKEN: z.string().min(1, 'OPENCLAW_GATEWAY_TOKEN es obligatorio (mismo valor que en la app)'),
  MISSION_CONTROL_URL: z.string().default('http://localhost:3000'),
  MISSION_CONTROL_TOKEN: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  AGENT_NAME: z.string().default('Agent'),
  AGENT_MODEL: z.string().default(DEFAULT_MODEL),
  AGENT_EFFORT: z.string().default('high'),
  AGENT_TIMEOUT_MS: z.coerce.number().default(600_000),
  AGENT_MD: z.string().optional(),
  AGENTS_CONFIG: z.string().default('./agents.json'),
  AGENTS_CONFIG_REFRESH_MS: z.coerce.number().default(300_000),
  DEFAULT_LOCALE: z.enum(['es', 'en']).default('es'),
  // z.stringbool() (no z.coerce.boolean()): coerce.boolean() runs JS's
  // `Boolean(str)`, which is `true` for ANY non-empty string — so the literal
  // env value "false" coerced to `true`, silently defeating this and every
  // other boolean flag in this file. Found while restarting the daemon for
  // PRP 29's verification (ALLOW_CODING_TOOLS=false in .env was actually
  // granting Bash/Edit/Write; DAEMON_ALLOW_MULTIPLE=false was actually
  // skipping the PRP 17 single-instance lock).
  ALLOW_CODING_TOOLS: z.stringbool().default(false),
  // Salta el lock de instancia única (PRP 17). Por defecto false: dos daemons
  // sobre la MISMA instalación (mismo DATA_DIR) es el footgun que dispara crons
  // duplicados. Ponlo en 1 solo si sabes lo que haces (segunda instancia sin
  // scheduler, o tests).
  DAEMON_ALLOW_MULTIPLE: z.stringbool().default(false),
  DATA_DIR: z.string().default('./data'),
  // Public Action schemas only. This cache must never contain endpoint,
  // template, ciphertext, or credential fields and never authorizes effects.
  CUSTOM_ACTIONS_PUBLIC_CACHE: z.string().default('./data/custom-actions.public.json'),
  ACK_GRACE_MS: z.coerce.number().default(8_000),
  CRON_TZ: z.string().default('America/Mexico_City'),
  CRON_CONFIG: z.string().default('./crons.json'),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_ALLOWED_USER_IDS: z.string().optional(),
  TELEGRAM_VOICE_REPLIES: z.stringbool().default(true),
  GROQ_API_KEY: z.string().optional(),
  ELEVENLABS_API_KEY: z.string().optional(),
  ELEVENLABS_VOICE_ID: z.string().optional(),
  ELEVENLABS_TTS_MODEL: z.string().default('eleven_flash_v2_5'),
  LOG_LEVEL: z.string().default('info'),
  // Umbral de utilización (0-100) al que usage-watch avisa por Telegram (PRP
  // 27) — una ventana de cupo que cruza esto una vez avisa una sola vez,
  // hasta que baje de nuevo. No confundir con el `status` que el propio SDK
  // reporta en rate_limit_event: ese dispara un aviso inmediato aparte,
  // independiente de este umbral.
  USAGE_ALERT_THRESHOLD: z.coerce.number().min(0).max(100).default(80),
})

function load() {
  const parsed = envSchema.safeParse(process.env)
  if (!parsed.success) {
    // pino aún no está disponible aquí — fallar rápido y claro
    console.error('[daemon] configuración inválida:')
    for (const issue of parsed.error.issues) {
      console.error(`  - ${issue.path.join('.')}: ${issue.message}`)
    }
    process.exit(1)
  }
  const env = parsed.data
  return {
    ...env,
    MISSION_CONTROL_TOKEN: env.MISSION_CONTROL_TOKEN || env.OPENCLAW_GATEWAY_TOKEN,
    DATA_DIR: path.resolve(env.DATA_DIR),
    CUSTOM_ACTIONS_PUBLIC_CACHE: path.resolve(env.CUSTOM_ACTIONS_PUBLIC_CACHE),
    CRON_CONFIG: path.resolve(env.CRON_CONFIG),
    AGENTS_CONFIG: path.resolve(env.AGENTS_CONFIG),
  }
}

export const config = load()
export type Config = typeof config
