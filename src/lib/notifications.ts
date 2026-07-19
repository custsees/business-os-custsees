import { DEFAULT_LOCALE, isLocale } from '@/i18n/config'

// Notificaciones localizadas por el RECEPTOR (PRP-03), no por quien dispara la
// acción: un hogar/equipo bilingüe recibe cada alerta en el idioma de quien la
// recibe. Ver src/app/api/openclaw/action/route.ts para el equivalente server-side.
const TASK_ASSIGNED_TITLE = {
  es: 'Nueva tarea asignada',
  en: 'New task assigned',
} as const

export function taskAssignedTitle(recipientLocale?: string | null): string {
  return TASK_ASSIGNED_TITLE[isLocale(recipientLocale) ? recipientLocale : DEFAULT_LOCALE]
}

/**
 * Send a push notification when a task is assigned to someone.
 * Best-effort: failures are silently ignored so they never block UI.
 */
export async function notifyTaskAssigned(
  assigneeId: string,
  taskTitle: string,
  taskId: string,
  currentUserId?: string,
  recipientLocale?: string | null,
) {
  // Don't notify yourself
  if (currentUserId && assigneeId === currentUserId) return

  try {
    await fetch('/api/notifications/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: assigneeId,
        title: taskAssignedTitle(recipientLocale),
        body: taskTitle,
        url: '/',
        tag: `task-assigned-${taskId}`,
      }),
    })
  } catch {
    // Best-effort — never block the UI
  }
}
