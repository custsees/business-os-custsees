import type { Locale } from '@/i18n/config'

/**
 * Demo chat transcripts (demo-mode epic, PRP 08) — fictional conversations
 * showing the full vocabulary a real conversation can contain: a tool
 * call, a delegation handoff, a multi-turn exchange. Fully separate from
 * `useChat`'s real SSE streaming machinery (1200+ lines) and
 * `/api/chat/sessions` — see `DemoChat.tsx`'s header comment for why this
 * is a new, deliberately simpler tree rather than a `demo` prop threaded
 * through the real chat panel.
 */
export type DemoMessageRole = 'user' | 'assistant' | 'tool' | 'delegate'

export interface DemoChatMessage {
  role: DemoMessageRole
  text: string
  /** Set on `tool`/`delegate` messages — the tool name or the agent handed off to. */
  detail?: string
}

export interface DemoConversationSeed {
  id: string
  agentName: string
  firstPrompt: Record<Locale, string>
  messages: Record<Locale, DemoChatMessage[]>
  hoursAgo: number
}

const CONVERSATIONS: DemoConversationSeed[] = [
  {
    id: 'demo-chat-briefing',
    agentName: 'Operator',
    firstPrompt: { en: "Prepare Monday's briefing with a focus on finances", es: 'Prepara el briefing del lunes con foco en finanzas' },
    hoursAgo: 3,
    messages: {
      en: [
        { role: 'user', text: "Prepare Monday's briefing with a focus on finances" },
        { role: 'tool', text: 'Queried the last 30 days of movements.', detail: 'query_finanzas' },
        { role: 'delegate', text: 'Handed off the burn/runway numbers to Finance Analyst for a second pass.', detail: 'Finance Analyst' },
        { role: 'assistant', text: "Here's the Monday briefing: income is up 4% week over week, burn is flat, and runway holds at 14 months. Full breakdown is in the Finances tab." },
      ],
      es: [
        { role: 'user', text: 'Prepara el briefing del lunes con foco en finanzas' },
        { role: 'tool', text: 'Consulté los movimientos de los últimos 30 días.', detail: 'query_finanzas' },
        { role: 'delegate', text: 'Delegué los números de burn/runway a Finance Analyst para una segunda revisión.', detail: 'Finance Analyst' },
        { role: 'assistant', text: 'Aquí está el briefing del lunes: los ingresos subieron 4% semana contra semana, el burn está estable, y el runway se mantiene en 14 meses. El detalle completo está en la pestaña de Finanzas.' },
      ],
    },
  },
  {
    id: 'demo-chat-month-close',
    agentName: 'Finance Analyst',
    firstPrompt: { en: 'How are we closing the month? Give me burn and runway', es: '¿Cómo cerramos el mes? Dame burn y runway' },
    hoursAgo: 20,
    messages: {
      en: [
        { role: 'user', text: 'How are we closing the month? Give me burn and runway' },
        { role: 'tool', text: 'Pulled the latest close and category breakdown.', detail: 'query_finanzas' },
        { role: 'assistant', text: 'Monthly burn came in at $12,400, slightly under the trailing average. At the current rate, runway is 14.2 months.' },
      ],
      es: [
        { role: 'user', text: '¿Cómo cerramos el mes? Dame burn y runway' },
        { role: 'tool', text: 'Obtuve el último cierre y el desglose por categoría.', detail: 'query_finanzas' },
        { role: 'assistant', text: 'El burn mensual fue de $12,400, un poco por debajo del promedio reciente. Al ritmo actual, el runway es de 14.2 meses.' },
      ],
    },
  },
  {
    id: 'demo-chat-festival',
    agentName: 'Events Scout',
    firstPrompt: { en: 'Add the festival events to the calendar', es: 'Agrega los eventos del festival al calendario' },
    hoursAgo: 30,
    messages: {
      en: [
        { role: 'user', text: 'Add the festival events to the calendar' },
        { role: 'tool', text: 'Found 3 upcoming family events nearby.', detail: 'query_local_event_sources' },
        { role: 'tool', text: 'Created 3 calendar events.', detail: 'create_event' },
        { role: 'assistant', text: "Added all three — the Saturday market, the outdoor film night, and Sunday's food festival. All on the Family calendar." },
      ],
      es: [
        { role: 'user', text: 'Agrega los eventos del festival al calendario' },
        { role: 'tool', text: 'Encontré 3 eventos familiares cercanos próximos.', detail: 'query_local_event_sources' },
        { role: 'tool', text: 'Creé 3 eventos de calendario.', detail: 'create_event' },
        { role: 'assistant', text: 'Agregué los tres — el mercado del sábado, la noche de cine al aire libre, y el festival de comida del domingo. Todos en el calendario Familiar.' },
      ],
    },
  },
  {
    id: 'demo-chat-thursday-post',
    agentName: 'Content Writer',
    firstPrompt: { en: "Publish Thursday's post and schedule the next one", es: 'Publica el post del jueves y agenda el siguiente' },
    hoursAgo: 48,
    messages: {
      en: [
        { role: 'user', text: "Publish Thursday's post and schedule the next one" },
        { role: 'tool', text: 'Created a follow-up task for next week\'s draft.', detail: 'create_task' },
        { role: 'assistant', text: "Thursday's post is live. I've queued next week's draft as a task on the board, due Tuesday." },
      ],
      es: [
        { role: 'user', text: 'Publica el post del jueves y agenda el siguiente' },
        { role: 'tool', text: 'Creé una tarea de seguimiento para el borrador de la próxima semana.', detail: 'create_task' },
        { role: 'assistant', text: 'El post del jueves ya está publicado. Dejé el borrador de la próxima semana como tarea en el tablero, con vencimiento el martes.' },
      ],
    },
  },
  {
    id: 'demo-chat-board-cleanup',
    agentName: 'Operator',
    firstPrompt: { en: "Organize the board: close what's done", es: 'Organiza el tablero: cierra lo terminado' },
    hoursAgo: 72,
    messages: {
      en: [
        { role: 'user', text: "Organize the board: close what's done" },
        { role: 'tool', text: 'Reviewed 14 open tasks.', detail: 'query_tasks' },
        { role: 'tool', text: 'Marked 5 tasks done.', detail: 'update_task' },
        { role: 'assistant', text: 'Closed 5 finished tasks and left the rest untouched — 9 still open, none overdue.' },
      ],
      es: [
        { role: 'user', text: 'Organiza el tablero: cierra lo terminado' },
        { role: 'tool', text: 'Revisé 14 tareas abiertas.', detail: 'query_tasks' },
        { role: 'tool', text: 'Marqué 5 tareas como terminadas.', detail: 'update_task' },
        { role: 'assistant', text: 'Cerré 5 tareas terminadas y dejé el resto sin tocar — 9 siguen abiertas, ninguna vencida.' },
      ],
    },
  },
]

export function demoConversations(locale: Locale) {
  return CONVERSATIONS.map((c) => ({
    id: c.id,
    agentName: c.agentName,
    firstPrompt: c.firstPrompt[locale],
    hoursAgo: c.hoursAgo,
  })).sort((a, b) => a.hoursAgo - b.hoursAgo)
}

export function demoConversationMessages(id: string, locale: Locale): DemoChatMessage[] | null {
  const seed = CONVERSATIONS.find((c) => c.id === id)
  return seed ? seed.messages[locale] : null
}
