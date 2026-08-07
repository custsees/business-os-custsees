import type { Job } from '../data'

export function buildJobBrief(job: Job, locale: 'es' | 'en'): string {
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
  const askBody = isEs
    ? `Divide este job en tareas concretas y accionables, y archívalas bajo el proyecto «${job.name}» usando la herramienta \`create_task\` con \`project: "${job.name}"\`. Si alguna parte del alcance no está clara, pregúntame antes de crearlas.`
    : `Break this job into concrete, actionable tasks and file them under the project "${job.name}" using the \`create_task\` tool with \`project: "${job.name}"\`. If any part of the scope is unclear, ask me before creating them.`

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
  brief += `\n## ${askLabel}\n${askBody}\n`

  return brief
}
