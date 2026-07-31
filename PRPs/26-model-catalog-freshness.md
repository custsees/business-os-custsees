# PRP 26 — Modelos al día: descubrimiento en vivo, un solo catálogo, y cero cambios silenciosos

> **Status: ✅ IMPLEMENTED (2026-07-31).** Las 10 fases landed en
> `feat/model-catalog-freshness`. Verificado: `npm run typecheck` (app +
> daemon), `npm run build`, `npm run i18n:lint` limpios, `npm test -w daemon`
> 133/133 (8 tests nuevos de `model-discovery.test.ts`, 7 de
> `model-catalog.test.ts`).
>
> **Paso 0 sin `ANTHROPIC_API_KEY` real** — ninguna instalación disponible en
> esta sesión tenía la llave configurada, así que el roster curado (`opus-5`,
> `sonnet-5`, `haiku-4-5-20251001`, `fable-5`, `opus-4-8` legacy) se armó contra
> los ids que el propio entorno de ejecución declaraba como canónicos, no
> inventados. Esto de paso **resolvió la ambigüedad que el PRP señalaba**: el
> catálogo del daemon decía `claude-haiku-4-5` y `model-store.ts` decía
> `claude-haiku-4-5-20251001` — el entorno confirma que la forma con fecha es
> la correcta, y así quedó en `models.ts`. Un daemon con llave real corregirá
> cualquier cosa que haya cambiado desde entonces vía el descubrimiento en vivo,
> sin que nadie tenga que volver a tocar el roster.
>
> **Desviaciones del plan, todas deliberadas:**
> - `model-discovery.ts` se partió en un núcleo puro (`model-discovery-core.ts`,
>   sin import de `config.js`) + un wrapper delgado — el plan original no
>   distinguía los dos archivos. Se hizo así porque **todo** test existente del
>   daemon evita `config.js` a propósito (mismo patrón que
>   `registry-core.ts`/`registry.ts`), para no depender de
>   `OPENCLAW_GATEWAY_TOKEN` en el entorno de test; descubierto al auditar los
>   8 archivos de test existentes antes de escribir el propio.
> - `registry.test.ts` afirmaba `operator!.model === 'claude-opus-4-8'` contra
>   `agents.example.json` — corregido a `claude-opus-5` tras subir el default
>   de ese archivo (fase 8), no estaba listado como archivo a tocar en el plan.
> - La ruta app-side del botón "Buscar modelos nuevos" es nueva
>   (`/api/settings/agents/models/refresh`, no mencionada por nombre en el
>   diseño original) — sigue el mismo patrón `forwardToDaemon` + `isOwnerOrAdmin`
>   que el resto de `/api/settings/agents/*`.
> - Las claves i18n nuevas (`newerModelAvailable`, `catalogSummary`,
>   `discoveryUnavailable`, `discoveryFailed`, `refreshModels`,
>   `fieldModelNotInCatalog`, `modelCatalogUnavailable`) landed bajo
>   `settings.agents.*` — el namespace que `AgentsTab`/`AgentCard`/
>   `AgentDetailModal`/`NewAgentForm` ya usan — en vez del
>   `capabilities.agents.models.*` que el diseño sugería, siguiendo el patrón
>   de "reusar sin renombrar" ya establecido en PRP 25 para estos mismos
>   componentes.

## Léelo primero: el repo no tiene forma de enterarse

El catálogo de modelos que la app le ofrece al dueño es este array, escrito a mano:

```ts
// daemon/src/agent/commands.ts:12-17
export const MODELS: ModelEntry[] = [
  { value: 'claude-opus-4-8', displayName: 'Opus 4.8', supportsEffort: true },
  { value: 'claude-fable-5',  displayName: 'Fable 5',  supportsEffort: true },
  { value: 'claude-sonnet-5', displayName: 'Sonnet 5', supportsEffort: true },
  { value: 'claude-haiku-4-5', displayName: 'Haiku 4.5', supportsEffort: false },
]
```

Su modelo insignia es **Opus 4.8**. Hoy ya existe **Opus 5** (`claude-opus-5`).
Nadie hizo nada mal: **no existe ningún camino por el cual este repo pudiera
haberse enterado.** El array solo cambia cuando un humano lo edita, y nada avisa
cuándo tocaba editarlo. Ese es el problema que cierra este PRP — no "subir el id",
sino que la próxima vez no haga falta esta conversación.

Y la deriva ya empezó. Hay **una segunda lista** de modelos, en la app:

```ts
// src/features/chat/stores/model-store.ts:9-17
const DISPLAY_NAMES: Record<string, string> = {
  'claude-fable-5': 'Fable 5',
  'claude-opus-4-8': 'Opus 4.8',
  'claude-opus-4-7': 'Opus 4.7',        // ← no está en el catálogo del daemon
  'claude-opus-4-6': 'Opus 4.6',        // ← no está en el catálogo del daemon
  'claude-sonnet-5': 'Sonnet 5',
  'claude-sonnet-4-6': 'Sonnet 4.6',    // ← no está en el catálogo del daemon
  'claude-haiku-4-5-20251001': 'Haiku 4.5',  // ← el catálogo usa el alias sin fecha
}
```

Cuatro de siete ids no existen en el catálogo que gobierna los pickers, y el de
Haiku usa la forma con fecha mientras el catálogo usa el alias. **Dos listas,
ninguna verdadera.** Ninguna de las dos conoce Opus 5.

## Lo que SÍ está bien hoy (no romperlo)

Vale la pena decirlo antes de proponer cambios, porque acota el trabajo:

| Ya funciona | Dónde |
|---|---|
| **Los tres pickers leen del mismo catálogo.** `/models` (picker del chat), `/agents/config` (pickers de Capabilities → Agents) y el comando `/model` salen todos de `MODELS`. No hay que unificar tres fuentes: hay que hacer que la única fuente se entere. | `daemon/src/http/routes/models.ts`, `.../agents.ts:57`, `commands.ts:63-71` |
| **La capa de datos ya es compatible hacia adelante.** `model` se valida como `z.string().min(1)`, nunca como enum — ni en la app (`/api/settings/agents`), ni en el daemon (`registry-core.ts:25`), ni en crons (`scheduler/types.ts:39`). Un id que salió ayer se puede guardar hoy sin tocar código. | El hueco es **descubrirlo y ofrecerlo**, no permitirlo. |
| **Las descripciones faltantes degradan en silencio, no truenan.** `modelDescription()` devuelve `''` para un id desconocido. | `commands.ts:33-35` |
| **El fallback de nombre bonito ya maneja ids nuevos.** `modelDisplayName('claude-opus-5')` → `"Opus 5"` por regex, sin entrada en el mapa. | `model-store.ts:19-31` |

## Decisiones fijadas con el dueño

1. **Descubrimiento en vivo + catálogo curado, fusionados.** El daemon consulta
   `GET https://api.anthropic.com/v1/models` (cache ~6h) y lo mezcla con la lista
   curada. Un modelo nuevo aparece en los pickers **sin desplegar nada**.
2. **El catálogo curado no desaparece.** La API devuelve *todo* lo que la llave
   alcanza, incluida una cola larga de modelos viejos. Volcar eso crudo sería un
   picker peor que el de hoy. Lo curado manda en orden y en copy; lo descubierto
   solo **añade**.
3. **Avisar, nunca cambiar solo.** Ningún agente cambia de modelo por su cuenta.
   Capabilities → Agents muestra una pista de "hay uno más nuevo" y el dueño
   decide con un clic. Cambiar el modelo de un agente cambia su costo y su
   comportamiento; no es una decisión del sistema.
4. **Default de fábrica = `claude-opus-5`**; `claude-opus-4-8` se queda en el
   catálogo marcado como generación anterior. **La instalación actual no cambia
   sola** — su `.env` y sus filas en `agent_fleet_config` mandan.
5. **Si no se puede preguntar, se dice.** Sin `ANTHROPIC_API_KEY`, o si la
   llamada falla, el catálogo curado se sirve igual y la respuesta declara que el
   descubrimiento no corrió. Mismo criterio que la pestaña Credentials de PRP 25:
   *"no pude preguntar"* nunca se renderiza como *"no hay"*.

---

## Diseño

### 1. `daemon/src/agent/models.ts` (nuevo) — el catálogo, sin dependencias

Hoy `MODELS` vive en `commands.ts`, que importa `registry.js` → que importa
`config.js`. Eso impide que `config.ts` use el catálogo para su propio default
(ciclo de imports). Un módulo hoja lo resuelve:

```ts
export interface ModelEntry {
  value: string
  displayName: string
  supportsEffort?: boolean
  /** 'curated' = de esta lista; 'discovered' = vino de la API y no está curado. */
  origin?: 'curated' | 'discovered'
  /** Generación anterior: elegible y renderizable, pero no se recomienda. */
  legacy?: boolean
}

/** El default de fábrica. ÚNICO lugar donde se escribe. */
export const DEFAULT_MODEL = 'claude-opus-5'

export const CURATED_MODELS: ModelEntry[] = [...]
```

`config.ts` pasa a `AGENT_MODEL: z.string().default(DEFAULT_MODEL)`; `commands.ts`
re-exporta `MODELS` desde aquí para no tocar sus ~6 sitios de uso.

**Cuál es la lista curada exacta se decide al implementar, no ahora.** Este
documento no debe congelar un roster que puede haber cambiado para cuando alguien
lo ejecute — eso es precisamente el bug que estamos cerrando. El implementador
corre el `curl` de la sección de Verificación **primero**, y arma la lista contra
lo que la cuenta realmente alcanza. Lo que sí queda fijo:

- `claude-opus-5` entra como insignia y es `DEFAULT_MODEL`.
- `claude-opus-4-8` se queda con `legacy: true` (decisión 4).
- Se conservan Sonnet 5, Haiku 4.5 y Fable 5 con la copy que ya tienen.
- **Verificar la forma del id de Haiku** contra la API: el catálogo usa
  `claude-haiku-4-5` y `model-store.ts` usa `claude-haiku-4-5-20251001`. Uno de
  los dos está mal; gana el que la API reconozca.

### 2. `daemon/src/agent/model-discovery.ts` (nuevo) — preguntar a Anthropic

```
GET https://api.anthropic.com/v1/models?limit=100
  x-api-key: $ANTHROPIC_API_KEY
  anthropic-version: 2023-06-01
→ { data: [{ type: 'model', id, display_name, created_at }], has_more, last_id }
```

```ts
interface DiscoveryResult {
  models: { id: string; displayName: string; createdAt: string }[]
  /** null = no se pudo preguntar. Distinto de [] = se preguntó y no hubo nada nuevo. */
  error: string | null
  fetchedAt: string | null
}
export async function discoverModels(): Promise<DiscoveryResult>
```

Reglas, todas deliberadas:

- **Sin `ANTHROPIC_API_KEY` ⇒ ni se intenta.** `error: 'no-api-key'`. El daemon
  puede correr autenticado por suscripción de Claude Code, sin llave suelta; eso
  no es una falla, es una configuración válida.
- **Timeout de 5 s** (`AbortSignal.timeout`) y **una sola página** (`limit=100`
  cubre el roster completo con holgura; si `has_more` viniera `true` se pagina
  hasta 3 veces y se corta). Nunca bloquear un turno por esto.
- **Cache de 6 h en memoria**, más un `refresh()` explícito. El daemon es un
  proceso largo; 6 h significa que un modelo nuevo aparece el mismo día.
- **Fallo = silencioso pero registrado.** `log.warn` una vez, se sirve lo curado,
  y `error` viaja en la respuesta HTTP para que la UI lo pueda decir.
- **Nunca cachear un fallo como si fuera un resultado.** Un error deja el cache
  anterior intacto (si lo había) y reintenta al siguiente pedido pasado un
  backoff corto (60 s), no a las 6 h.

### 3. La fusión — `resolveModelCatalog(locale)`

Es donde se gana o se pierde este PRP. La regla:

```
1. Empieza con CURATED_MODELS, en su orden, tal cual (origin: 'curated').
2. De lo descubierto, DESCARTA todo id que ya esté curado.
3. De lo que queda, conserva solo los ids con created_at MÁS NUEVO que el
   created_at más nuevo entre los curados que la API sí reconoció.
4. Esos se anexan al final con origin: 'discovered', ordenados por created_at
   descendente.
```

El paso 3 es el que evita el vertedero: sin él, el picker se llenaría de
`claude-3-haiku-20240307` y compañía. Con él, solo entra lo genuinamente nuevo.

Y dos reglas de honestidad:

- **Nunca se esconde un modelo curado porque el descubrimiento no lo devolvió.**
  Una llave con acceso parcial, o un fallo transitorio, no deben encoger el
  picker en silencio. Lo curado se sirve siempre.
- **`supportsEffort` de un modelo descubierto es una heurística, no un hecho.**
  Se infiere `false` si el id contiene `haiku`, `true` en cualquier otro caso, y
  el campo se marca como inferido. Documentarlo en el código: es una suposición
  que puede fallar, y la consecuencia de fallar es un 400 de la API en el primer
  turno, no una corrupción de datos.

Salida (la consume `/models` y `/agents/config`):

```ts
{
  models: ModelEntry[],
  discovery: {
    ran: boolean,            // false ⇒ no había llave, o falló
    error: string | null,
    fetchedAt: string | null,
    newCount: number,        // cuántos entraron por descubrimiento
  }
}
```

### 4. Rutas del daemon

| Ruta | Cambio |
|---|---|
| `GET /models` | Sirve el catálogo fusionado + el bloque `discovery`. `current` no cambia. |
| `GET /agents/config` | Igual: `models` pasa a ser el fusionado, y gana el bloque `discovery`. |
| `GET /model` | Sin cambios de forma. Su `displayName` ahora resuelve también contra ids descubiertos, en vez de caer al id crudo. |
| `POST /models/refresh` (nuevo) | Invalida el cache de descubrimiento y vuelve a preguntar. Auth de bearer como el resto. Lo usa el botón "Buscar modelos nuevos" de la UI. |

`resolveModel()` (el que resuelve `/model opus 5`) pasa a buscar contra el
catálogo fusionado, así que **`/model opus-5` funciona el día que sale**, sin
deploy.

### 5. App — matar la lista duplicada

`src/features/chat/stores/model-store.ts` pierde su `DISPLAY_NAMES`. El
`modelDisplayName()` por regex se queda (ya resuelve `claude-opus-5` → `Opus 5`
correctamente y es el fallback honesto cuando el daemon no contestó). Los
nombres *curados* llegan por `/api/chat/models` como ya llegan hoy al
`ModelPicker`; el store solo necesita nombrar el id activo, y para eso el regex
basta. **Cero listas de modelos en el código de la app.**

### 6. App — la pista de "hay uno más nuevo" (Capabilities → Agents)

En `AgentsTab`: si el modelo de un agente **no** es el primer entry no-`legacy`
del catálogo, la tarjeta muestra un chip discreto — *"Opus 5 disponible"* — y el
modal trae un botón que solo precarga el select. **No guarda nada solo.**

Un encabezado compacto en la pestaña Agents resume el estado del catálogo:
`"12 modelos · 1 nuevo detectado · consultado hace 2 h"` con un botón de
recarga (→ `POST /models/refresh`). Si `discovery.ran === false`, dice
**"no se pudo consultar el catálogo de Anthropic — mostrando la lista curada"**,
nunca un silencio que se lea como "esto es todo lo que hay".

### 7. Dos bugs de honestidad que hay que arreglar de paso

Aparecieron durante la auditoría. Ambos se activan justamente cuando un id sale
del catálogo — es decir, precisamente en el escenario que este PRP crea:

- **`AgentDetailModal.tsx:336-344`** — `<select value={form.model}>` sin una
  `<option>` que empate. Si el modelo guardado del agente no está en el catálogo
  (porque es descubierto y el descubrimiento no corrió, o porque quedó `legacy`
  y se filtró), el navegador **muestra la primera opción de la lista**. La
  pantalla diría "Opus 5" mientras el agente corre con otra cosa. Arreglo:
  cuando `form.model` no esté en `models`, inyectar una `<option>` con ese id
  marcada *"(no está en el catálogo)"*. Mismo arreglo en `NewAgentForm.tsx:175`.
- **`NewAgentForm.tsx:44`** — `emptyForm(models[0]?.value ?? '', ...)`. Si el
  daemon está caído, el catálogo llega vacío y el formulario arranca con
  `model: ''`, que el zod de `/api/settings/agents` rechaza con un error
  genérico. Arreglo: caer a `DEFAULT_MODEL` y deshabilitar el submit con un
  mensaje claro de "no se pudo cargar el catálogo".

### 8. El default de fábrica, en un solo lugar

Hoy `claude-opus-4-8` está escrito a mano en cinco sitios:

| Archivo | Qué hacer |
|---|---|
| `daemon/src/config.ts:12` | → `z.string().default(DEFAULT_MODEL)` |
| `.env.example:111` | → `claude-opus-5` (es copy de ejemplo, se actualiza a mano) |
| `daemon/.env.example:13` | → `claude-opus-5` |
| `deploy/vps-bootstrap.sh:84` | → `claude-opus-5` |
| `daemon/agents.example.json` (3 entradas) | Insignia → `claude-opus-5`; las de scout se quedan en Sonnet 5 (elección deliberada de costo, no deriva) |
| `src/features/deck/lib/mock.ts:44-48` | Datos mock; actualizar por coherencia visual, sin impacto funcional |

Solo el primero es código. Los demás son ejemplos, y una nota en cada uno debe
apuntar a `DEFAULT_MODEL` como la fuente real.

### 9. i18n

- `daemon/src/i18n.ts`: `modelDescriptions` gana la entrada de `claude-opus-5` en
  `es` y `en`, y la de `claude-opus-4-8` se reescribe como generación anterior.
  Un id descubierto **no lleva descripción** — el `''` que ya devuelve
  `modelDescription()` es la respuesta correcta, y la UI muestra el chip "nuevo"
  en su lugar.
- `src/messages/{es,en}.json`: namespace nuevo `capabilities.agents.models.*` —
  `newerAvailable`, `catalogSummary`, `discoveryUnavailable`, `refresh`,
  `notInCatalog`, `discoveredBadge`, `legacyBadge`. Correr `npm run i18n:lint`.

### 10. Documentación

| Archivo | Qué cambia |
|---|---|
| `daemon/README.md` | La sección de model/effort explica el catálogo fusionado, el cache de 6 h, y que sin `ANTHROPIC_API_KEY` se sirve solo lo curado. |
| `docs/CAPABILITIES.md` | La sección de Agents documenta la pista de modelo nuevo y el botón de recarga — incluido que **avisar no es adoptar**. |
| `docs/AGENT-SERVER.md` | Nueva forma de `GET /models` (bloque `discovery`) y la ruta `POST /models/refresh`. |
| `AGENTS.md` | Una línea en las convenciones: los ids de modelo no se escriben a mano fuera de `daemon/src/agent/models.ts`. |
| `.env.example` / `daemon/.env.example` | Comentar que `AGENT_MODEL` vacío ⇒ `DEFAULT_MODEL`, y que el catálogo se refresca solo si hay `ANTHROPIC_API_KEY`. |

---

## Trampas que este diseño evita a propósito

- **El vertedero.** Volcar `GET /v1/models` crudo en el picker lo llenaría de
  modelos de 2024. El filtro por `created_at` contra el curado más nuevo es lo
  único que separa "descubrimiento" de "ruido".
- **El picker que encoge.** Si el descubrimiento manda y falla, el dueño abre
  Agents y ve menos modelos que ayer, sin explicación. Por eso lo curado se
  sirve siempre y lo descubierto solo añade.
- **"No pude preguntar" renderizado como "no hay".** Es literalmente el bug que
  PRP 25 documenta con `latest_close: null` mostrándose como patrimonio cero.
  Por eso `discovery.ran` es un booleano explícito y no se infiere de
  `newCount === 0`.
- **El select que miente.** Un `<select>` sin option que empate no falla: muestra
  otra cosa. En una pantalla cuyo trabajo es decirte con qué modelo corre tu
  agente, eso es peor que un error.
- **La adopción silenciosa.** Saltar todos los agentes al modelo nuevo cambiaría
  el costo mensual del dueño sin que nadie lo pidiera.
- **Un turno bloqueado por una llamada de catálogo.** Timeout de 5 s, cache, y el
  descubrimiento **nunca** en el camino caliente de `/chat/stream`.

## No-goals

- **Tabla de precios / cálculo de costo por modelo.** El repo no tiene ninguna
  hoy (`usage` guarda tokens, no dólares). Añadirla es otro PRP.
- **Alias `latest-opus` por agente.** Se evaluó y se descartó (decisión 3): un
  agente cuyo modelo cambia solo es exactamente lo que el dueño no quiere.
- **Migrar agentes existentes.** Ni automática ni en lote. Un clic por agente.
- **Descubrimiento de modelos de Bedrock/Vertex.** El endpoint es de la API de
  Anthropic. Una instalación en Bedrock cae a lo curado, que es correcto.
- **Deprecar `supportsEffort` hacia el modelo de *adaptive thinking*.** El SDK ya
  traduce `effort`; tocar eso es un cambio de comportamiento sin pedido.

---

## Fases

Cada fase: commit + push. PR al final.

1. **Catálogo hoja.** Crear `daemon/src/agent/models.ts` con `ModelEntry`,
   `DEFAULT_MODEL`, `CURATED_MODELS` (roster armado contra el `curl` de
   Verificación, paso 0). `commands.ts` re-exporta; `config.ts` usa
   `DEFAULT_MODEL`. Sin cambios de comportamiento todavía salvo el roster.
2. **Descubrimiento.** `model-discovery.ts` + cache + `discoverModels()`. Test
   unitario con `fetch` inyectado: sin llave, con fallo, con éxito, con `has_more`.
3. **Fusión.** `resolveModelCatalog()` + tests del filtro por `created_at`
   (descubierto viejo se descarta, descubierto nuevo entra, curado nunca se cae).
4. **Rutas.** `/models`, `/agents/config`, `/model`, `POST /models/refresh`.
   `resolveModel()` contra el fusionado.
5. **App: matar la duplicada.** `DISPLAY_NAMES` fuera de `model-store.ts`;
   verificar que `ModelPicker` y el Header siguen nombrando bien el modelo activo.
6. **App: los dos bugs del select.** `AgentDetailModal` + `NewAgentForm`
   (option inyectada + fallback a `DEFAULT_MODEL`). Independientes del resto —
   valen por sí solos.
7. **App: la pista y el resumen.** Chip "hay uno más nuevo" en `AgentCard`,
   encabezado de catálogo + botón de recarga en `AgentsTab`, i18n.
8. **Defaults y ejemplos.** Los 5 sitios de la tabla de §8.
9. **Docs.** Los 5 archivos de §10.
10. **Verificación.** `npm run typecheck` (app + daemon), `npm run build`,
    `npm run i18n:lint`, `npm test -w daemon`.

## Verificación

**Paso 0, antes de escribir código** — el roster real sale de aquí, no de este
documento:

```bash
curl -s https://api.anthropic.com/v1/models?limit=100 \
  -H "x-api-key: $ANTHROPIC_API_KEY" \
  -H "anthropic-version: 2023-06-01" | jq '.data[] | {id, display_name, created_at}'
```

Si la instalación no tiene `ANTHROPIC_API_KEY` a mano, el implementador **debe
decirlo** y armar la lista curada con lo que sepa, dejando el descubrimiento
como el mecanismo que la corregirá en cuanto haya llave — no inventar ids.

Luego:

1. `GET /models` sin `ANTHROPIC_API_KEY`: devuelve lo curado con
   `discovery.ran === false`. El picker se ve igual que hoy.
2. `GET /models` con llave: aparece Opus 5 (y cualquier otro más nuevo).
   Segunda llamada dentro de 6 h no vuelve a pegarle a la red (verificar por log).
3. `POST /models/refresh` fuerza la consulta.
4. Con la red cortada: se sigue sirviendo lo curado, un `warn` en el log, y la
   UI dice que no pudo consultar.
5. `/model opus 5` en el chat cambia el modelo y emite `model_changed`.
6. Un agente guardado con un id fuera del catálogo abre el modal mostrando **ese**
   id, marcado como no catalogado — no la primera opción de la lista.
7. Daemon apagado: Capabilities → Agents no truena, "+ Nuevo agente" no permite
   crear con `model: ''`.
8. La instalación actual sigue corriendo con el modelo de su `.env` — el default
   nuevo no la movió.

## Criterios de aceptación

- Un modelo nuevo publicado por Anthropic aparece en los tres pickers **sin
  editar código ni desplegar**, en ≤6 h (o inmediato con el botón de recarga).
- No queda ninguna lista de ids de modelo fuera de `daemon/src/agent/models.ts`
  (mock y `.example` aparte, ambos anotados como tales).
- Ninguna superficie muestra un modelo distinto del que un agente realmente usa.
- "No se pudo consultar" y "no hay modelos nuevos" se ven distintos en pantalla.
- Ningún agente, cron o instalación cambia de modelo sin un clic humano.
- `typecheck` (app + daemon), `build`, `i18n:lint` y los tests del daemon limpios.

## Preguntas abiertas

Ninguna. Las tres decisiones de diseño (descubrimiento, adopción, default)
quedaron fijadas con el dueño antes de escribir esto; el roster exacto se
resuelve con el paso 0 de Verificación, deliberadamente al implementar y no aquí.
