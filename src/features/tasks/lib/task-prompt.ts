export interface TaskPromptInput {
  taskId: string
  title: string
  description: string
  projectName: string | null
}

/**
 * The draft handed to the chat when someone asks the agent about one task
 * (autonomy-task-loop-closure PRP 01). Deliberately ends after a labelled
 * prompt for the ask: this is prefilled and NEVER auto-sent (see
 * useAskAgent), so the cursor lands on a fresh line where the human types
 * what they actually want.
 *
 * Context comes only from what the task panel already holds — the task's own
 * fields plus its project name. No autonomy-job lookup on purpose: the tasks
 * surface must keep working with the autonomy module disabled (which 404s
 * everywhere by design). The agent has `query_tasks` if it needs more.
 *
 * Locale-branched inline rather than through next-intl, matching
 * job-brief.ts: this is chat message CONTENT, not UI chrome.
 */
export function buildTaskPrompt(input: TaskPromptInput, locale: 'es' | 'en'): string {
  const isEs = locale === 'es'

  const header = isEs
    ? `Sobre la tarea #${input.taskId} «${input.title}»`
    : `About task #${input.taskId} "${input.title}"`
  const projectLabel = isEs ? 'Proyecto:' : 'Project:'
  const descriptionLabel = isEs ? 'Descripción de la tarea:' : 'Task description:'
  const askLabel = isEs ? 'Qué necesito:' : 'What I need:'

  let prompt = `${header}\n`

  if (input.projectName) {
    prompt += `\n**${projectLabel}** ${input.projectName}\n`
  }

  const description = input.description.trim()
  if (description) {
    prompt += `\n**${descriptionLabel}**\n${description}\n`
  }

  prompt += `\n**${askLabel}**\n`

  return prompt
}
