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
  const skillsLabel = isEs ? 'Skills requeridos:' : 'Required skills:'
  const projectLabel = isEs ? 'Proyecto donde archivar las tareas:' : 'Project to file tasks under:'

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

  if (job.skill_names && job.skill_names.length > 0) {
    brief += `\n**${skillsLabel}** ${job.skill_names.join(', ')}\n`
  }

  brief += `\n**${projectLabel}** ${job.name}\n`

  return brief
}
