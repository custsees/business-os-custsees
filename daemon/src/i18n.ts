import { config } from './config.js'

/**
 * The daemon's own locale support (PRP-03, business-os-custsees/PRPs/completed/epics/i18n).
 * Deliberately NOT a full i18n framework — the daemon's fixed copy is a dozen
 * strings (/model, /effort replies, the interrupt message, the system-prompt
 * locale directive). Free-text agent replies are already multilingual (the
 * model itself decides that); this only covers copy the daemon authors itself.
 */
export type Locale = 'es' | 'en'

export function isLocale(value: unknown): value is Locale {
  return value === 'es' || value === 'en'
}

/** Clamps arbitrary/untrusted input (query params, JSON body fields) to a concrete Locale. */
export function resolveLocale(value: unknown): Locale {
  return isLocale(value) ? value : config.DEFAULT_LOCALE
}

interface DaemonMessages {
  modelsAvailable: (list: string) => string
  modelActiveSuffix: string
  modelUnknown: (name: string) => string
  modelChanged: (displayName: string, value: string) => string
  effortsAvailable: (list: string) => string
  effortActiveSuffix: string
  effortReset: (value: string) => string
  effortInvalid: (value: string) => string
  effortChanged: (displayName: string) => string
  agentsAvailable: (list: string) => string
  agentActiveSuffix: string
  agentUnknown: (id: string) => string
  agentSwitched: (name: string, id: string) => string
  interrupted: string
  localeDirective: (locale: Locale) => string
  modelDescriptions: Record<string, string>
  effortDescriptions: Record<string, string>
  /** mcp-app-connections PRP 05, decisión 12: confirmación de una acción remota "commit" en un turno interactivo — la preview correspondiente ya corrió sin pedir permiso y le mostró el diff al humano en el chat. */
  remoteMutatingConfirmQuestion: (appName: string, toolLabel: string) => string
  /** Mismo turno, pero cron (sin humano al otro lado) — se niega, nunca se pregunta. Cubre tanto commit como direct_effect. */
  remoteMutatingDeniedCron: (appName: string) => string
  /** El humano respondió "No" (o no respondió a tiempo). Cubre tanto commit como direct_effect. */
  remoteMutatingDeclined: (appName: string) => string
  /** dapta-mcp-integration PRP 04: confirmación de una acción remota direct_effect (sin preview del provider, ej. create_voice_agent) — `summary` son los campos normalizados, ya formateados, o null si no hay ninguno reconocible. */
  remoteDirectEffectConfirmQuestion: (appName: string, toolLabel: string, summary: string | null) => string
  /** dapta-mcp-integration PRP 05: el límite por hora de la conexión se alcanzó — nunca se pregunta, se niega directamente y se le dice al modelo que no reintente en bucle. */
  remoteRateLimited: (appName: string, retryAfterMinutes: number) => string
  confirmYes: string
  confirmNo: string
}

const MESSAGES: Record<Locale, DaemonMessages> = {
  es: {
    modelsAvailable: (list) => `Modelos disponibles:\n${list}\n\nUsa \`/model <nombre>\` para cambiar.`,
    modelActiveSuffix: ' (activo)',
    modelUnknown: (name) => `No conozco el modelo \`${name}\`. Usa \`/model\` para ver la lista.`,
    modelChanged: (displayName, value) => `Modelo cambiado a **${displayName}** (\`${value}\`).`,
    effortsAvailable: (list) => `Niveles de esfuerzo:\n${list}\n\nUsa \`/effort <nivel>\` o \`/effort default\`.`,
    effortActiveSuffix: ' (activo)',
    effortReset: (value) => `Esfuerzo restablecido a **${value}**.`,
    effortInvalid: (value) => `Nivel \`${value}\` inválido. Usa \`/effort\` para ver la lista.`,
    effortChanged: (displayName) => `Esfuerzo cambiado a **${displayName}**.`,
    agentsAvailable: (list) => `Agentes disponibles:\n${list}\n\nUsa \`/use <id>\` para hablar con otro.`,
    agentActiveSuffix: ' (en uso)',
    agentUnknown: (id) => `No conozco al agente \`${id}\`. Usa \`/agents\` para ver la lista.`,
    agentSwitched: (name, id) => `Ahora hablas con **${name}** (\`${id}\`). Empiezo una sesión nueva con esta persona.`,
    interrupted: 'Turno interrumpido.',
    localeDirective: (locale) =>
      `El usuario prefiere comunicarse en "${locale}". Responde en ese idioma salvo que el usuario cambie explícitamente de idioma durante la conversación.`,
    modelDescriptions: {
      'claude-opus-5': 'El más capaz para trabajo agéntico — por defecto',
      'claude-fable-5': 'Máxima inteligencia (Claude 5) — turnos más largos y costo mayor',
      'claude-sonnet-5': 'Rápido con calidad casi-Opus en código y agentes',
      'claude-haiku-4-5-20251001': 'El más rápido y económico para tareas simples',
      'claude-opus-4-8': 'Generación anterior a Opus 5 — sigue disponible, ya no es el default',
    },
    effortDescriptions: {
      low: 'Tareas cortas y sensibles a latencia',
      medium: 'Balance costo/calidad para trabajo rutinario',
      high: 'Por defecto — trabajo sensible a inteligencia',
      xhigh: 'Código y trabajo agéntico exigente',
      max: 'Corrección por encima del costo',
    },
    remoteMutatingConfirmQuestion: (appName, toolLabel) => `¿Permitir que ejecute "${toolLabel}" en ${appName}? Esta acción puede enviar, borrar o cambiar datos ahí.`,
    remoteMutatingDeniedCron: (appName) => `No puedo ejecutar esa acción en ${appName} desde un job programado — cambia datos reales y no hay nadie que la confirme. Un owner/admin puede ejecutarla desde el chat.`,
    remoteMutatingDeclined: (appName) => `No se ejecutó la acción en ${appName} — no se confirmó a tiempo o se rechazó.`,
    remoteDirectEffectConfirmQuestion: (appName, toolLabel, summary) =>
      `¿Permitir ejecutar "${toolLabel}" en ${appName}?${summary ? ` (${summary})` : ''} Esto surte efecto de inmediato — no hay paso de vista previa, y reintentar puede crear un duplicado.`,
    remoteRateLimited: (appName, retryAfterMinutes) =>
      `${appName} alcanzó su límite de uso por hora. Vuelve a intentar en unos ${retryAfterMinutes} minuto(s) — no reintentes en bucle mientras tanto.`,
    confirmYes: 'Sí, permitir',
    confirmNo: 'No, cancelar',
  },
  en: {
    modelsAvailable: (list) => `Available models:\n${list}\n\nUse \`/model <name>\` to switch.`,
    modelActiveSuffix: ' (active)',
    modelUnknown: (name) => `I don't know model \`${name}\`. Use \`/model\` to see the list.`,
    modelChanged: (displayName, value) => `Model switched to **${displayName}** (\`${value}\`).`,
    effortsAvailable: (list) => `Effort levels:\n${list}\n\nUse \`/effort <level>\` or \`/effort default\`.`,
    effortActiveSuffix: ' (active)',
    effortReset: (value) => `Effort reset to **${value}**.`,
    effortInvalid: (value) => `Invalid level \`${value}\`. Use \`/effort\` to see the list.`,
    effortChanged: (displayName) => `Effort switched to **${displayName}**.`,
    agentsAvailable: (list) => `Available agents:\n${list}\n\nUse \`/use <id>\` to talk to another one.`,
    agentActiveSuffix: ' (in use)',
    agentUnknown: (id) => `I don't know agent \`${id}\`. Use \`/agents\` to see the list.`,
    agentSwitched: (name, id) => `You're now talking to **${name}** (\`${id}\`). Starting a fresh session with this persona.`,
    interrupted: 'Turn interrupted.',
    localeDirective: (locale) =>
      `The user prefers to communicate in "${locale}". Reply in that language unless the user explicitly switches languages during the conversation.`,
    modelDescriptions: {
      'claude-opus-5': 'Most capable for agentic work — default',
      'claude-fable-5': 'Maximum intelligence (Claude 5) — longer turns, higher cost',
      'claude-sonnet-5': 'Fast with near-Opus quality for code and agents',
      'claude-haiku-4-5-20251001': 'Fastest and cheapest for simple tasks',
      'claude-opus-4-8': 'Previous generation before Opus 5 — still available, no longer the default',
    },
    effortDescriptions: {
      low: 'Short, latency-sensitive tasks',
      medium: 'Cost/quality balance for routine work',
      high: 'Default — intelligence-sensitive work',
      xhigh: 'Demanding code and agentic work',
      max: 'Correctness over cost',
    },
    remoteMutatingConfirmQuestion: (appName, toolLabel) => `Allow running "${toolLabel}" on ${appName}? This action can send, delete, or change data there.`,
    remoteMutatingDeniedCron: (appName) => `I can't run that action on ${appName} from a scheduled job — it changes real data and there's no one to confirm it. An owner/admin can run it from chat.`,
    remoteMutatingDeclined: (appName) => `The action on ${appName} did not run — it wasn't confirmed in time or was declined.`,
    remoteDirectEffectConfirmQuestion: (appName, toolLabel, summary) =>
      `Allow running "${toolLabel}" on ${appName}?${summary ? ` (${summary})` : ''} This takes effect immediately — there's no preview step, and retrying can create a duplicate.`,
    remoteRateLimited: (appName, retryAfterMinutes) =>
      `${appName} hit its hourly usage limit. Try again in about ${retryAfterMinutes} minute(s) — don't retry in a loop in the meantime.`,
    confirmYes: 'Yes, allow',
    confirmNo: 'No, cancel',
  },
}

export function messages(locale: Locale): DaemonMessages {
  return MESSAGES[locale]
}
