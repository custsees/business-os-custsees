import type { CerebroEdge, CerebroEdgeKind, CerebroGraph, CerebroNode, CerebroNodeDetail, CerebroNodeType } from '../types'
import type { Locale } from '@/i18n/config'

/**
 * Demo Artificial Brain graph (demo-mode epic, PRP 07) — a constructed
 * `CerebroGraph` object, not read from any filesystem. Necessary because
 * the real graph comes from `graph.ts`'s server-side parser of
 * `MEMORY_ROOT` (a real directory on disk) — there is no "point at a
 * different folder" option for a demo the way other surfaces in this app
 * have a swappable data source; constructing the object directly is the
 * only client-side option, which happens to be exactly what the epic's
 * interception rule already requires everywhere else.
 *
 * All ids are prefixed `demo-` and every node's content is about a
 * fictional small consulting practice ("Nimbus Studio") — no relation to
 * any real project, client, or person.
 */

interface DemoNodeSeed {
  id: string
  type: CerebroNodeType
  title: Record<Locale, string>
  description: Record<Locale, string> | null
  content: Record<Locale, string>
  tags: string[]
  daysOld: number
}

const NODES: DemoNodeSeed[] = [
  {
    id: 'demo-memory/user/working-style.md',
    type: 'user',
    title: { en: 'Working style notes', es: 'Notas de estilo de trabajo' },
    description: { en: 'How this owner likes to collaborate.', es: 'Cómo le gusta colaborar a este dueño.' },
    content: {
      en: 'Prefers written updates over calls, reviews PRs same-day, and would rather see three small pull requests than one large one. Direct feedback is welcome and expected.',
      es: 'Prefiere actualizaciones por escrito antes que llamadas, revisa PRs el mismo día, y prefiere tres pull requests pequeños a uno grande. La retroalimentación directa es bienvenida y esperada.',
    },
    tags: ['workflow'],
    daysOld: 12,
  },
  {
    id: 'demo-memory/project/website-relaunch.md',
    type: 'project',
    title: { en: 'Website relaunch', es: 'Relanzamiento del sitio web' },
    description: { en: 'Rebuilding the marketing site on the new design system.', es: 'Reconstruyendo el sitio de marketing sobre el nuevo sistema de diseño.' },
    content: {
      en: 'Rebuilding the marketing site on the new design system, targeting a launch before the fall conference. Content migration is the long pole — see the content calendar for the cutover plan.',
      es: 'Reconstruyendo el sitio de marketing sobre el nuevo sistema de diseño, con lanzamiento antes de la conferencia de otoño. La migración de contenido es lo más lento — ver el calendario de contenido para el plan de corte.',
    },
    tags: ['web', 'design'],
    daysOld: 3,
  },
  {
    id: 'demo-memory/project/client-onboarding.md',
    type: 'project',
    title: { en: 'Client onboarding flow', es: 'Flujo de onboarding de clientes' },
    description: { en: 'A guided first-week experience for new clients.', es: 'Una experiencia guiada de primera semana para nuevos clientes.' },
    content: {
      en: 'A guided first-week experience for new clients: welcome email, kickoff call template, shared workspace setup. Built around the same idempotency-key pattern used for webhook retries, so a client who re-submits the intake form never gets duplicated.',
      es: 'Una experiencia guiada de primera semana para nuevos clientes: email de bienvenida, plantilla de llamada de arranque, configuración de espacio compartido. Construido con el mismo patrón de clave de idempotencia usado para reintentos de webhooks, así un cliente que reenvía el formulario nunca se duplica.',
    },
    tags: ['ops'],
    daysOld: 20,
  },
  {
    id: 'demo-memory/project/content-calendar.md',
    type: 'project',
    title: { en: 'Q3 content calendar', es: 'Calendario de contenido Q3' },
    description: { en: 'What ships, and when, through the quarter.', es: 'Qué se publica, y cuándo, durante el trimestre.' },
    content: {
      en: 'What ships and when through the quarter — three case studies, a redesign announcement, and the fall conference talk. Tied to the website relaunch: nothing publishes until the new site is live.',
      es: 'Qué se publica y cuándo durante el trimestre — tres casos de estudio, un anuncio de rediseño, y la charla de la conferencia de otoño. Ligado al relanzamiento del sitio: nada se publica hasta que el sitio nuevo esté en vivo.',
    },
    tags: ['content'],
    daysOld: 8,
  },
  {
    id: 'demo-memory/feedback/async-updates.md',
    type: 'feedback',
    title: { en: 'Prefers async updates over calls', es: 'Prefiere actualizaciones asíncronas sobre llamadas' },
    description: null,
    content: {
      en: 'Confirmed twice now: a written status update lands better than a status call. Default to a short doc or message; offer a call only when something needs real back-and-forth.',
      es: 'Confirmado dos veces ya: una actualización escrita cae mejor que una llamada de estado. Por defecto, un documento corto o mensaje; ofrecer llamada solo cuando algo necesita ida y vuelta real.',
    },
    tags: ['workflow'],
    daysOld: 45,
  },
  {
    id: 'demo-memory/feedback/small-prs.md',
    type: 'feedback',
    title: { en: 'Confirmed: ship small PRs', es: 'Confirmado: enviar PRs pequeños' },
    description: null,
    content: {
      en: 'Reaffirmed after the client-onboarding project: reviewing one 40-file PR took three days; the follow-up work split into six small PRs took three days total, reviewed the same day each landed. Keep splitting.',
      es: 'Reafirmado después del proyecto de onboarding de clientes: revisar un PR de 40 archivos tomó tres días; el trabajo de seguimiento dividido en seis PRs pequeños tomó tres días en total, revisado el mismo día que cada uno llegó. Seguir dividiendo.',
    },
    tags: ['workflow'],
    daysOld: 18,
  },
  {
    id: 'demo-memory/feedback/terse-commits.md',
    type: 'feedback',
    title: { en: 'Wants terse commit messages', es: 'Quiere mensajes de commit breves' },
    description: null,
    content: {
      en: 'One line, imperative mood, no bullet-point essay. The "why" belongs in the PR description, not the commit — commits get read in `git log`, PRs get read once.',
      es: 'Una línea, modo imperativo, sin ensayo de viñetas. El "por qué" va en la descripción del PR, no en el commit — los commits se leen en `git log`, los PRs se leen una vez.',
    },
    tags: ['workflow'],
    daysOld: 60,
  },
  {
    id: 'demo-memory/reference/design-system.md',
    type: 'reference',
    title: { en: 'Design system in Figma', es: 'Sistema de diseño en Figma' },
    description: { en: 'Where the source-of-truth components live.', es: 'Dónde viven los componentes fuente de verdad.' },
    content: {
      en: 'The design system lives in a single Figma file, "Nimbus Components." Every screen in the website relaunch should trace back to a component in that file — if it doesn\'t exist yet, that\'s a design task, not an improvised one-off.',
      es: 'El sistema de diseño vive en un único archivo de Figma, "Nimbus Components." Cada pantalla del relanzamiento del sitio debe rastrearse a un componente de ese archivo — si no existe aún, es una tarea de diseño, no un improvisado único.',
    },
    tags: ['design'],
    daysOld: 30,
  },
  {
    id: 'demo-memory/reference/support-inbox.md',
    type: 'reference',
    title: { en: 'Support inbox is Front', es: 'El buzón de soporte es Front' },
    description: null,
    content: {
      en: 'Client support runs through Front, not a shared inbox. Every thread gets a category tag on close — that tagging is what feeds the quarterly "what clients actually ask about" review.',
      es: 'El soporte a clientes corre por Front, no un buzón compartido. Cada hilo recibe una etiqueta de categoría al cerrarse — ese etiquetado alimenta la revisión trimestral de "qué preguntan realmente los clientes."',
    },
    tags: ['ops'],
    daysOld: 90,
  },
  {
    id: 'demo-memory/reference/staging-url.md',
    type: 'reference',
    title: { en: 'Staging environment', es: 'Ambiente de staging' },
    description: null,
    content: {
      en: 'Every branch deploys to its own preview URL automatically. The shared staging environment (the one clients see) only updates from `main`, via the blue-green pipeline — never a direct push.',
      es: 'Cada branch se despliega a su propia URL de preview automáticamente. El ambiente de staging compartido (el que ven los clientes) solo se actualiza desde `main`, vía el pipeline blue-green — nunca un push directo.',
    },
    tags: ['ops'],
    daysOld: 40,
  },
  {
    id: 'demo-knowledge/concepts/idempotency-keys.md',
    type: 'concept',
    title: { en: 'Idempotency keys', es: 'Claves de idempotencia' },
    description: { en: 'Making a retried request safe to repeat.', es: 'Hacer que una solicitud reintentada sea segura de repetir.' },
    content: {
      en: 'An idempotency key lets a client safely retry a request — a payment, a form submission, a webhook — without risking a duplicate. The server remembers the key and returns the FIRST result on any repeat, rather than executing again.',
      es: 'Una clave de idempotencia permite a un cliente reintentar de forma segura una solicitud — un pago, un envío de formulario, un webhook — sin riesgo de duplicado. El servidor recuerda la clave y devuelve el PRIMER resultado en cualquier repetición, en vez de ejecutar de nuevo.',
    },
    tags: ['engineering'],
    daysOld: 25,
  },
  {
    id: 'demo-knowledge/concepts/circuit-breaker.md',
    type: 'concept',
    title: { en: 'Circuit breaker pattern', es: 'Patrón circuit breaker' },
    description: null,
    content: {
      en: 'When a downstream dependency starts failing, a circuit breaker stops sending it requests for a cooldown window instead of retrying forever — protecting both the failing service and the caller\'s own resources.',
      es: 'Cuando una dependencia downstream empieza a fallar, un circuit breaker deja de enviarle solicitudes durante una ventana de enfriamiento en vez de reintentar por siempre — protegiendo tanto al servicio que falla como los recursos propios del que llama.',
    },
    tags: ['engineering'],
    daysOld: 55,
  },
  {
    id: 'demo-knowledge/concepts/feature-flags.md',
    type: 'concept',
    title: { en: 'Feature flags', es: 'Feature flags' },
    description: null,
    content: {
      en: 'A feature flag ships code dark and turns it on separately from deploy — decoupling "is this code live" from "is this code visible." Lets a risky change go out quietly, then flip on for one client before everyone.',
      es: 'Un feature flag despliega código apagado y lo enciende por separado del deploy — desacoplando "este código está vivo" de "este código es visible." Permite que un cambio riesgoso salga en silencio, y luego se active para un cliente antes que para todos.',
    },
    tags: ['engineering'],
    daysOld: 70,
  },
  {
    id: 'demo-knowledge/concepts/blue-green-deploys.md',
    type: 'concept',
    title: { en: 'Blue-green deploys', es: 'Despliegues blue-green' },
    description: null,
    content: {
      en: 'Two identical production environments; traffic points at one while the other gets the new version, then a single switch moves everyone over. Rollback is the same switch, flipped back — no redeploy needed.',
      es: 'Dos ambientes de producción idénticos; el tráfico apunta a uno mientras el otro recibe la versión nueva, y luego un solo cambio mueve a todos. El rollback es el mismo cambio, revertido — sin necesidad de redeploy.',
    },
    tags: ['engineering'],
    daysOld: 15,
  },
  {
    id: 'demo-knowledge/connections/idempotency-for-webhooks.md',
    type: 'connection',
    title: { en: 'Why idempotency matters for webhooks', es: 'Por qué la idempotencia importa para webhooks' },
    description: { en: 'Synthesized from a real incident.', es: 'Sintetizado de un incidente real.' },
    content: {
      en: 'A payment provider retried a webhook after a slow response, and without an idempotency key it would have charged twice. The fix applied the same key pattern already used in client onboarding — one idea, two places.',
      es: 'Un proveedor de pagos reintentó un webhook después de una respuesta lenta, y sin una clave de idempotencia habría cobrado dos veces. La solución aplicó el mismo patrón de clave ya usado en el onboarding de clientes — una idea, dos lugares.',
    },
    tags: ['engineering'],
    daysOld: 22,
  },
  {
    id: 'demo-knowledge/connections/flags-vs-branches.md',
    type: 'connection',
    title: { en: 'Feature flags vs long-lived branches', es: 'Feature flags vs branches de larga vida' },
    description: null,
    content: {
      en: 'A long-lived branch and a feature flag solve the same problem — "not ready for everyone yet" — but a branch defers the merge conflict while a flag defers the ROLLOUT. Merging early and flagging keeps the diff small forever.',
      es: 'Un branch de larga vida y un feature flag resuelven el mismo problema — "aún no listo para todos" — pero un branch difiere el conflicto de merge mientras un flag difiere el DESPLIEGUE. Fusionar temprano y usar flag mantiene el diff pequeño para siempre.',
    },
    tags: ['engineering'],
    daysOld: 65,
  },
  {
    id: 'demo-knowledge/connections/deploy-strategy-comparison.md',
    type: 'connection',
    title: { en: 'Deploy strategy comparison', es: 'Comparación de estrategias de despliegue' },
    description: null,
    content: {
      en: 'Blue-green gives instant rollback but doubles infrastructure cost during the switch; a circuit breaker doesn\'t replace either — it protects what\'s ALREADY live from a dependency\'s bad day, a different axis entirely.',
      es: 'Blue-green da rollback instantáneo pero duplica el costo de infraestructura durante el cambio; un circuit breaker no reemplaza a ninguno — protege lo que YA está en vivo de un mal día de una dependencia, un eje completamente distinto.',
    },
    tags: ['engineering'],
    daysOld: 5,
  },
]

// [from, to, kind] — deliberately spans every CerebroEdgeKind at least once.
const EDGE_SEEDS: Array<[string, string, CerebroEdgeKind]> = [
  ['demo-memory/user/working-style.md', 'demo-memory/feedback/async-updates.md', 'mention'],
  ['demo-memory/user/working-style.md', 'demo-memory/feedback/small-prs.md', 'mention'],
  ['demo-memory/user/working-style.md', 'demo-memory/feedback/terse-commits.md', 'mention'],
  ['demo-memory/project/website-relaunch.md', 'demo-memory/reference/design-system.md', 'link'],
  ['demo-memory/project/website-relaunch.md', 'demo-memory/project/content-calendar.md', 'link'],
  ['demo-memory/project/website-relaunch.md', 'demo-memory/reference/staging-url.md', 'link'],
  ['demo-memory/project/client-onboarding.md', 'demo-knowledge/concepts/idempotency-keys.md', 'link'],
  ['demo-memory/project/client-onboarding.md', 'demo-memory/reference/support-inbox.md', 'link'],
  ['demo-memory/project/content-calendar.md', 'demo-memory/project/website-relaunch.md', 'link'],
  ['demo-memory/feedback/small-prs.md', 'demo-memory/project/client-onboarding.md', 'mention'],
  ['demo-memory/reference/staging-url.md', 'demo-knowledge/concepts/blue-green-deploys.md', 'wiki'],
  ['demo-knowledge/concepts/idempotency-keys.md', 'demo-knowledge/connections/idempotency-for-webhooks.md', 'connects'],
  ['demo-knowledge/concepts/idempotency-keys.md', 'demo-memory/project/client-onboarding.md', 'wiki'],
  ['demo-knowledge/concepts/circuit-breaker.md', 'demo-knowledge/connections/deploy-strategy-comparison.md', 'connects'],
  ['demo-knowledge/concepts/feature-flags.md', 'demo-knowledge/connections/flags-vs-branches.md', 'connects'],
  ['demo-knowledge/concepts/blue-green-deploys.md', 'demo-knowledge/connections/deploy-strategy-comparison.md', 'connects'],
  ['demo-knowledge/connections/deploy-strategy-comparison.md', 'demo-knowledge/concepts/blue-green-deploys.md', 'wiki'],
  ['demo-knowledge/connections/flags-vs-branches.md', 'demo-knowledge/concepts/feature-flags.md', 'wiki'],
  ['demo-knowledge/connections/idempotency-for-webhooks.md', 'demo-memory/project/client-onboarding.md', 'wiki'],
  ['demo-memory/project/website-relaunch.md', 'demo-memory/project/website-relaunch.md#web', 'tag'],
  ['demo-memory/project/content-calendar.md', 'demo-memory/project/content-calendar.md#content', 'tag'],
  ['demo-knowledge/concepts/idempotency-keys.md', 'demo-knowledge/concepts/idempotency-keys.md#engineering', 'tag'],
]

// One broken ref, deliberately — the graph's own "isolated/broken" UI has
// nothing to show without one. Points at a node that was never authored.
const BROKEN_REF = { from: 'demo-memory/project/content-calendar.md', ref: 'demo-memory/project/conference-talk-outline.md' }

function buildNode(seed: DemoNodeSeed, locale: Locale, degree: number): CerebroNode {
  return {
    id: seed.id,
    type: seed.type,
    title: seed.title[locale],
    description: seed.description ? seed.description[locale] : null,
    excerpt: seed.content[locale].slice(0, 140),
    tags: seed.tags,
    date: null,
    daysOld: seed.daysOld,
    lines: seed.content[locale].split('\n').length + 4,
    degree,
  }
}

export function demoCerebroGraph(locale: Locale): CerebroGraph {
  const degree = new Map<string, number>()
  for (const [from, to] of EDGE_SEEDS) {
    degree.set(from, (degree.get(from) ?? 0) + 1)
    degree.set(to, (degree.get(to) ?? 0) + 1)
  }

  const nodes = NODES.map((seed) => buildNode(seed, locale, degree.get(seed.id) ?? 0))
  const edges: CerebroEdge[] = EDGE_SEEDS
    .filter(([, to]) => !to.includes('#')) // tag edges below use a synthetic id; real graph.ts models tags differently, so drop the placeholder pair from the edge list itself
    .map(([source, target, kind]) => ({ source, target, kind }))

  const tagCounts: Record<string, number> = {}
  for (const seed of NODES) {
    for (const tag of seed.tags) tagCounts[tag] = (tagCounts[tag] ?? 0) + 1
  }

  return {
    ok: true,
    nodes,
    edges,
    meta: {
      generatedAt: new Date().toISOString(),
      fileCount: NODES.length,
      isolatedCount: nodes.filter((n) => n.degree === 0).length,
      brokenRefs: [BROKEN_REF],
      tagCounts,
    },
  }
}

export function demoCerebroNodeDetail(nodeId: string, locale: Locale): CerebroNodeDetail | null {
  const seed = NODES.find((n) => n.id === nodeId)
  if (!seed) return null

  const outlinks = EDGE_SEEDS
    .filter(([from, to]) => from === nodeId && !to.includes('#'))
    .map(([, to]) => to)
  const backlinks = EDGE_SEEDS
    .filter(([from, to]) => to === nodeId && from !== nodeId)
    .map(([from]) => from)

  const toRef = (id: string) => {
    const n = NODES.find((x) => x.id === id)
    return n ? { id: n.id, title: n.title[locale], type: n.type, kind: 'link' as CerebroEdgeKind } : null
  }

  const degree = outlinks.length + backlinks.length

  return {
    ...buildNode(seed, locale, degree),
    content: seed.content[locale],
    sourcePath: seed.id.replace(/^demo-/, '.claude/'),
    outlinks: [...new Set(outlinks)].map(toRef).filter((r): r is NonNullable<typeof r> => r !== null),
    backlinks: [...new Set(backlinks)].map(toRef).filter((r): r is NonNullable<typeof r> => r !== null),
  }
}
