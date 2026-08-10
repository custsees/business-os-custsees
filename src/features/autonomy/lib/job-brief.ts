import type { Job } from '../data'

/** Task counts already filed under this job's project, when it has one.
 * `total` counts every task whatever its status; `open` excludes
 * done/archived. Both are needed: 0 open with a non-zero total means the
 * previous batch was finished, not that nothing was ever built. */
export interface ExistingWork {
  open: number
  total: number
}

export function buildJobBrief(job: Job, locale: 'es' | 'en', existing?: ExistingWork): string {
  const isEs = locale === 'es'

  const title = isEs ? `Requerimientos para automatizar: ${job.name}` : `Requirements to automate: ${job.name}`
  const deptLabel = isEs ? 'Departamento:' : 'Department:'
  const whatItDoesLabel = isEs ? 'Qué hace:' : 'What it does:'
  const replacesLabel = isEs ? 'Reemplaza:' : 'Replaces:'
  const targetLabel = isEs ? 'Objetivo (Autónomo):' : 'Target (Autonomous):'
  const howToRunLabel = isEs ? 'Cómo se ejecuta:' : 'How to run:'
  const toolsLabel = isEs ? 'Herramientas requeridas:' : 'Required tools:'
  const blueprintLabel = isEs ? 'Blueprint:' : 'Blueprint:'
  const projectLabel = isEs ? 'Proyecto donde archivar las tareas:' : 'Project to file tasks under:'
  const askLabel = isEs ? 'Qué necesito de ti' : 'What I need from you'
  // The `Autonomy job:` marker stays ENGLISH in both locales on purpose: it's
  // a machine-readable stamp that makes a filed task self-describing wherever
  // it's later read, not display copy. Anything keying on it must not have to
  // match two spellings (autonomy-task-loop-closure PRP 01).
  const askBody = isEs
    ? `Divide este job en tareas concretas y accionables, y archívalas bajo el proyecto «${job.name}» usando la herramienta \`create_task\` con \`project: "${job.name}"\`. Empieza la descripción de cada tarea con la línea \`Autonomy job: ${job.name}\` para que la tarea se explique sola después. Si alguna parte del alcance no está clara, pregúntame antes de crearlas.\n\nAntes de crear tareas, verifica si tienes disponibles las herramientas \`create_skill\` y \`create_cron\`. Si las tienes y el alcance de este job se puede lograr como un skill + un horario (sin código de aplicación personalizado), ofrece construirlo directamente: crea el skill con la guía descrita arriba, crea el cron en un horario adecuado, y luego llama a \`link_job\` con tipo \`skill\` o \`cron\` apuntando a lo que construiste para que el progreso refleje evidencia real en lugar de una lista de tareas. Solo recurre a crear tareas si no tienes estas herramientas o si el job requiere código personalizado.`
    : `Break this job into concrete, actionable tasks and file them under the project "${job.name}" using the \`create_task\` tool with \`project: "${job.name}"\`. Start each task's description with the line \`Autonomy job: ${job.name}\` so the task is self-describing later. If any part of the scope is unclear, ask me before creating them.\n\nBefore filing tasks, check whether you have the \`create_skill\` and \`create_cron\` tools available. If you do, and this job's scope is achievable as a skill + a schedule (not custom application code), offer to build it directly: create the skill with the guidance from 'What it does' above, create the cron on an appropriate schedule, then call \`link_job\` with kind \`skill\` or \`cron\` pointing at what you built, so this job's progress reflects real evidence instead of a task list. Only fall back to filing tasks if you don't have these tools, or if the job genuinely needs custom code this mechanism can't produce.`

  // A job brief may identify an external outcome before this installation has
  // a protected destination for it. Preserve the business goal, but never
  // ask for a provider address in chat or task prose: the owner/admin must
  // enter it only through Integrations and can resume this same job after.
  const connectionHandoff = isEs
    ? 'Si este proceso necesita enviar datos a un destino externo fijo y no existe una Acción conectada activa, explica que falta una Conexión protegida. Dirige al owner/admin a Capabilities > Integrations > Agregar conexión con solo el propósito, proveedor probable, intención de horario y este contexto de proceso. No pidas ni incluyas una dirección, URL o secreto aquí. Conserva este objetivo para poder resumirlo después de la configuración.'
    : 'If this job needs to send data to a fixed external destination and no active Connected Action exists, explain that a protected Connection is missing. Direct the owner/admin to Capabilities > Integrations > Add Connection with only the purpose, likely provider, schedule intent, and this job context. Do not ask for or include an address, URL, or secret here. Preserve this goal so the work can resume after setup.'

  const setupRoute = `/capabilities?tab=integrations&job=${encodeURIComponent(job.id)}&return=/autonomia`
  const capabilityHandoff = isEs
    ? `Distingue tres casos antes de crear trabajo: (1) si ya tienes una Accion conectada activa compatible, reutilizala para el Skill, cron o evidencia; no crees otra Conexion ni afirmes que un proveedor esta conectado solo porque existe una receta. (2) Si falta el destino externo protegido, usa la ruta de configuracion [Agregar conexion](${setupRoute}) y conserva el objetivo para reanudarlo. (3) Solo si se necesita codigo de aplicacion personalizado que una Accion, Skill o cron no puede producir, explica ese limite y crea tareas concretas de codigo.`
    : `Distinguish three cases before creating work: (1) if you already have a compatible active Connected Action, reuse it for the Skill, cron, or evidence; do not create another Connection or claim a provider is connected merely because a recipe exists. (2) If the protected external destination is missing, use the setup route [Add Connection](${setupRoute}) and preserve the goal so it can resume. (3) Only when custom application code is genuinely required beyond what an Action, Skill, or cron can produce, explain that boundary and create concrete code tasks.`

  let brief = `# ${title}

**${deptLabel}** ${job.department}

## ${whatItDoesLabel}
${job.what_it_does}
`

  if (job.replaces) {
    brief += `\n## ${replacesLabel}\n${job.replaces}\n`
  }

  if (job.ladder?.autonomous) {
    brief += `\n## ${targetLabel}\n${job.ladder.autonomous}\n`
  }

  if (job.how_to_run) {
    brief += `\n## ${howToRunLabel}\n${job.how_to_run}\n`
  }

  if (job.tools && job.tools.length > 0) {
    brief += `\n**${toolsLabel}** ${job.tools.join(', ')}\n`
  }

  if (job.blueprint_name) {
    brief += `\n**${blueprintLabel}** ${job.blueprint_name}\n`
  }

  brief += `\n**${projectLabel}** ${job.name}\n`
  brief += `\n## ${askLabel}\n${askBody}\n\n${connectionHandoff}\n\n${capabilityHandoff}\n`

  // Re-brief guard: the project already holds work from an earlier build, so
  // the default instruction above ("break this job into tasks and file them")
  // would file a second full set. Say so explicitly and point at the tool that
  // lets the agent check for itself, rather than trusting it to infer.
  if (existing && existing.total > 0) {
    const warnLabel = isEs ? 'IMPORTANTE — este job ya se construyó antes' : 'IMPORTANT — this job was built before'
    const warnBody = isEs
      ? existing.open > 0
        ? `El proyecto «${job.name}» ya tiene ${existing.open} ${existing.open === 1 ? 'tarea abierta' : 'tareas abiertas'} (${existing.total} en total). Revísalas primero con \`query_tasks\` y agrega SOLO lo que genuinamente falte — no vuelvas a crear trabajo que ya está archivado ahí.`
        : `El proyecto «${job.name}» ya tiene ${existing.total} ${existing.total === 1 ? 'tarea' : 'tareas'}, todas completadas. Revísalas primero con \`query_tasks\` y agrega SOLO el trabajo de la siguiente fase — no vuelvas a crear lo que ya se terminó.`
      : existing.open > 0
        ? `The project "${job.name}" already has ${existing.open} open ${existing.open === 1 ? 'task' : 'tasks'} (${existing.total} total). Review them with \`query_tasks\` first and add ONLY what is genuinely missing — do not re-create work that is already filed there.`
        : `The project "${job.name}" already has ${existing.total} ${existing.total === 1 ? 'task' : 'tasks'}, all completed. Review them with \`query_tasks\` first and add ONLY the next phase of work — do not re-create what is already finished.`
    brief += `\n## ${warnLabel}\n${warnBody}\n`
  }

  return brief
}
