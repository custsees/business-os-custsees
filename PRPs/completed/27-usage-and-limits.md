# PRP 27 — Consumo: cupo semanal real, costo-equivalente honesto, y el aviso antes del muro

> **Status: ✅ IMPLEMENTED (2026-07-31).** Las 10 fases landed en
> `feat/usage-and-limits`. Verificado: `npm run typecheck` (app + daemon),
> `npm run build`, `npm run i18n:lint` limpios, `npm test -w daemon` 156/156
> (23 tests nuevos: 8 de `model-discovery`-style para `usage-probe`, 10 de
> `usage-watch-core`, 2 de tokens de cache, 2 de `rate_limit_event`, 1 del
> mecanismo de suscripción).
>
> **Tres bugs de datos reales encontrados y corregidos DURANTE la
> implementación** (no en la auditoría original — solo aparecieron al
> construir la agregación de la fase 5 y probarla contra la instalación real):
> - `handleConversationEvent`'s `'end'` (turnos `business-os` = web/Telegram/
>   delegación) nunca escribía `usage` a `conversations`, a diferencia del
>   handler de cron. 0 de 78 filas `business-os` tenían usage, incluidas 44
>   `done`. Corregido — y el zod schema de `openclaw.ts` ganó los campos de
>   cache que si no se habrían descartado en silencio.
> - PostgREST trunca a ~1000 filas SIN avisar sin importar el `.limit()`
>   pedido — verificado: una ventana de 7 días con el spam de fallos de
>   `finance-ingest` tenía 1073 filas reales, y una sola consulta devolvía
>   exactamente 1000. `GET /api/deck/usage` pagina de verdad (`.range()` en
>   loop) y expone `coverage.truncated` para el caso patológico de >50k filas.
> - Con el bug de arriba corregido, `conversations.usage` y
>   `chat_messages.metadata.usage` habrían contado CADA turno de chat web dos
>   veces (misma escritura, dos tablas). Resuelto usando `conversations` como
>   única fuente de agregación — ver la siguiente desviación.
>
> **Desviaciones del plan, todas deliberadas:**
> - **La agregación se simplificó de "dos silos" a uno solo.** El diseño
>   original (escrito antes de encontrar el bug de arriba) asumía fusionar
>   `conversations` + `chat_messages.metadata.usage`. Una vez corregido el bug,
>   ambas tablas contienen el MISMO evento para un turno de chat web —
>   sumarlas habría duplicado cada turno. `conversations` es, por diseño de su
>   propio schema ("history of agent/cron runs"), la fuente universal
>   (cron + business-os); `chat_messages.metadata.usage` sigue existiendo
>   solo para el `UsageBadge` de un turno individual en el chat.
> - **`usage-watch` NO es un cron job del scheduler.** Descubierto al
>   implementar la fase 8: todo job de `daemon/crons.json` corre a través de
>   `runTurn()` (un turno de agente real) — no existe el concepto de "job de
>   sistema" que corra código determinista sin invocar al modelo. La
>   comparación de umbral + el anti-spam necesitan ser deterministas entre
>   corridas efímeras sin memoria, algo que un prompt de LLM no puede
>   garantizar. Se implementó como un `setInterval` interno
>   (`daemon/src/agent/usage-watch.ts`), mismo idiom que
>   `AGENTS_CONFIG_REFRESH_MS` en `registry.ts` — arranca/para junto al
>   scheduler y el canal de Telegram en `index.ts`, no vive en
>   `crons.example.json`.
> - **La sonda de cupo abre una sesión del SDK que nunca le pide nada al
>   modelo.** Confirmado contra los tipos del SDK:
>   `usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET()` es un
>   control request, y el SDK documenta que esos "solo se soportan con
>   streaming input/output". `usage-probe.ts` pasa un async generator que no
>   produce ningún mensaje, espera el `system`/`init` de arranque, pide el
>   dato, y aborta — sin haber gastado un turno real. No se pudo verificar en
>   vivo en esta sesión (sin `ANTHROPIC_API_KEY`, ver más abajo); queda como
>   verificación manual pendiente.
> - **Sin `ANTHROPIC_API_KEY` real disponible en esta sesión** (igual que en
>   PRP 26), no se pudo ejercitar `usage-probe.ts`/`usage-watch.ts` contra el
>   SDK de verdad. Todo lo probado corrió contra los núcleos puros
>   (`usage-probe-core.ts`, `usage-watch-core.ts`) con un `probeFn`/estado
>   inyectado — el diseño de "wrapper delgado + núcleo puro" (mismo patrón que
>   `model-discovery.ts` en PRP 26) existe exactamente para que esto sea
>   posible sin credenciales reales.
> - **Los números de la auditoría original ($46.71, 90% en `finance-ingest`)
>   se confirmaron y empeoraron con más datos**: sobre una ventana de 7 días
>   completa (no solo la muestra de 2 días de la auditoría), el costo-
>   equivalente sube a ~$102 y los errores de `finance-ingest` sobre 1073
>   filas resultaron ser 901 (>90% de fallo) — el bloque de cobertura de la
>   vista existe precisamente para que ese número no quede escondido.

## Léelo primero: no estás gastando dinero, estás gastando cupo

Contra la instalación real, hoy mismo:

```
daemon/.env:  CLAUDE_CODE_OAUTH_TOKEN=<set>     ANTHROPIC_API_KEY=<vacío>
              # "Usando la suscripción de Claude (Pro/Max/Team) en vez de créditos de API"
```

Este daemon se autentica con una **suscripción**, no con créditos de API. Eso
cambia por completo qué significa la pregunta "¿cuánto llevamos gastado?":

| | Con `ANTHROPIC_API_KEY` | Con `CLAUDE_CODE_OAUTH_TOKEN` (esta instalación) |
|---|---|---|
| Qué te cobran | por token, factura variable | cuota fija mensual |
| Qué te limita | tu presupuesto | **ventanas de cupo (5h y 7 días)** |
| Qué significa `costUsd` | dinero real | *lo que habría costado a tarifas de API* |

Y sin embargo `costUsd` **sí está poblado** — el SDK lo reporta igual. Sobre
41 corridas de los últimos 2 días suma **$46.71**. Una pantalla que ponga ese
número arriba y lo llame "gastado" estaría mintiendo: nadie cobró esos $46.71.

**Esa es la trampa central que este PRP existe para no pisar.** El titular es la
utilización del cupo; el USD-equivalente va abajo, etiquetado como lo que es —
útil para comparar *qué* consume, inútil como cifra de dinero.

## El SDK ya expone justo lo que se pide, y no lo estamos leyendo

`node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts`:

```ts
// query.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET()
// → SDKControlGetUsageResponse
{
  session: { total_cost_usd, total_api_duration_ms, model_usage: Record<string, ModelUsage> },
  subscription_type: 'pro' | 'max' | 'team' | 'enterprise' | null,
  rate_limits_available: boolean,   // false para API key / Bedrock / Vertex
  rate_limits: {
    five_hour?:        { utilization: number|null, resets_at: string|null },
    seven_day?:        { utilization: number|null, resets_at: string|null },
    seven_day_opus?:   { ... },
    seven_day_sonnet?: { ... },
    model_scoped?: { display_name, utilization, resets_at }[],
    extra_usage?: { is_enabled, monthly_limit, used_credits, utilization },
  } | null
}
```

Y además un **evento push**, que llega solo cuando la información cambia:

```ts
type SDKRateLimitEvent = { type: 'rate_limit_event', rate_limit_info: SDKRateLimitInfo }
type SDKRateLimitInfo = {
  status: 'allowed' | 'allowed_warning' | 'rejected'
  rateLimitType?: 'five_hour' | 'seven_day' | 'seven_day_opus' | 'seven_day_sonnet' | ...
  utilization?: number   // 0-100
  resetsAt?: number
  ...
}
```

`translate.ts:222-234` hoy solo lee `total_cost_usd`, `input_tokens`,
`output_tokens`, `duration_ms`, `num_turns`. **Todo lo de arriba se descarta.**

> ⚠️ El método de usage está marcado
> `usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET` por el propio SDK.
> Este PRP lo usa igual — es la única fuente de cupo que existe — pero **detrás
> de un try/catch y un feature-flag implícito**: si el método desaparece o
> cambia de forma en una versión futura, la vista degrada a "no disponible" y el
> resto (costo-equivalente desde Supabase) sigue funcionando. Ver §5.

## Dos bugs de datos que un dashboard amplificaría

Encontrados auditando la instalación real, no hipotéticos:

**a) Los tokens de entrada están masivamente subcontados.** Sobre las mismas 41
corridas: `inputTokens` suma **4,052** contra **510,494** de output. Un ratio
imposible. La causa es `translate.ts:227` leyendo solo `rawUsage.input_tokens`
— el SDK reporta aparte `cache_read_input_tokens` y `cache_creation_input_tokens`
(`NonNullableUsage`), que es donde vive casi todo el input real de un agente con
system prompt grande. **Un gráfico de "tokens consumidos" construido sobre el
dato de hoy sería basura.** `costUsd` no tiene este problema (viene de
`total_cost_usd`, ya calculado sobre el uso completo).

**b) Las corridas que fallan no reportan nada.** De 392 filas de cron en 2 días:

```
done  / usage=sí :  41
error / usage=NO : 351      ← todas de finance-ingest
```

`finance-ingest` falló **351 veces en dos días**. Esas corridas consumieron cupo
real y no aparecen en ningún total. Cualquier "total de la semana" que este PRP
muestre va a ser un **piso, no un total** — y la pantalla tiene que decirlo, no
esconderlo. (Arreglar el propio `finance-ingest` está fuera de alcance aquí; lo
que sí entra es que su fracaso sea *visible* en vez de invisible.)

## Dónde está el dato hoy (dos silos, ninguno agregado)

| Fuente | Qué guarda | Quién escribe | Cobertura real |
|---|---|---|---|
| `conversations.usage` (jsonb) | crons + turnos de Telegram/delegación | `reportEnd()` → `/api/openclaw/event` | 41/392 filas (el resto son `error`) |
| `chat_messages.metadata.usage` | turnos de chat web | `/api/chat/complete` | 15/26 mensajes de assistant |

Ningún endpoint los suma. La única superficie de consumo que existe hoy es
`UsageBadge.tsx` — **un solo turno, en el chat, y ya**. `CategoryUsage` en el
Deck Home cuenta *invocaciones* por agente/tool/origen, nunca tokens ni costo.

Concentración real, últimos 2 días:

```
finance-ingest          $41.91   (90% del total)
local-events-daily       $2.01
daily-briefing           $1.46
telegram-daily-briefing  $1.32

claude-opus-4-8   37 corridas   $44.70
claude-sonnet-5    4 corridas    $2.01
```

Ese desglose es exactamente lo que hace útil al USD-equivalente: no como cifra
de dinero, sino como **la unidad común para comparar quién consume**.

## Decisiones fijadas con el dueño

1. **El cupo manda, el USD acompaña.** Titular = utilización de las ventanas de
   5h y 7 días (en vivo del SDK). El costo-equivalente va abajo, siempre
   etiquetado como "a tarifas de API", nunca como dinero gastado.
2. **Vista dedicada "Consumo" en `/deck`**, en el grupo Actividad (junto a
   Sesiones / Conversaciones / Logs / Timeline), más una tira compacta en el
   Home del Deck. Deck es el observatorio; esto es mirar, no configurar — la
   regla "mirar vs. tocar" de PRP 25.
3. **Medir + avisar.** Aviso por Telegram/push al cruzar umbral de cupo, o
   cuando el SDK emite `rate_limit_event` con `status: 'allowed_warning'`.
   **Nada se pausa solo** (ver No-goals).

---

## Diseño

### 1. Capturar lo que ya llega — `daemon/src/agent/translate.ts`

`UsageMeta` gana los campos que hoy se tiran al piso:

```ts
export interface UsageMeta {
  costUsd: number
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number       // NUEVO — donde vive el input real
  cacheCreationTokens: number   // NUEVO
  durationMs: number
  numTurns: number
  model?: string
  contextUsed?: number
  contextTotal?: number
}
```

- `handleResult()` lee `rawUsage.cache_read_input_tokens` /
  `cache_creation_input_tokens` (default 0, como el resto).
- El evento SSE `usage` los incluye. **Compat**: el `UsageBadge` de la app
  tolera su ausencia (turnos históricos no los tienen) — se trata `?? 0`, y el
  badge solo los muestra si > 0.
- `totalInputTokens = inputTokens + cacheReadTokens + cacheCreationTokens` es
  la cifra que la UI usa en cualquier agregado. `inputTokens` a secas **nunca**
  se grafica solo: es la mitad de la historia y ya nos engañó una vez.

### 2. El evento de cupo — `translate.ts` + un store en el daemon

`TurnTranslator.handle()` gana una rama para `msg.type === 'rate_limit_event'`:
guarda `rate_limit_info` en un **store de proceso** (`daemon/src/agent/rate-limit-store.ts`,
último valor conocido + `receivedAt`) y emite un evento SSE nuevo
`{ type: 'rate_limit', status, rateLimitType, utilization, resetsAt }` para que
el chat pueda reaccionar en vivo.

El store es deliberadamente **en memoria, no persistido**: es un dato de "ahora
mismo" cuya verdad vive en el servidor de Anthropic, no nuestro. Un daemon
recién arrancado simplemente no sabe todavía, y lo dice.

> Contrato SSE: el evento `usage` sigue yendo **antes** de `result` (regla dura
> de `AGENT-SERVER.md`). `rate_limit` es independiente y puede llegar en
> cualquier momento del turno — la app debe tratarlo como informativo, nunca
> como señal de fin de turno.

### 3. Consultar el cupo bajo demanda — `daemon/src/agent/usage-probe.ts`

El evento push solo llega **durante** un turno. Para que la pantalla sirva
también cuando nadie está hablando con el agente, hace falta poder preguntar:

```ts
export interface UsageProbe {
  available: boolean            // false ⇒ no se pudo preguntar (ver reason)
  reason?: 'no-subscription' | 'sdk-unsupported' | 'probe-failed'
  subscriptionType: string | null
  rateLimits: { window: string; utilization: number | null; resetsAt: string | null }[]
  session: { totalCostUsd: number; modelUsage: Record<string, ModelUsage> } | null
  fetchedAt: string
}
export async function probeUsage(opts?: { force?: boolean }): Promise<UsageProbe>
```

Implementación: abre un turno **efímero y mínimo** del SDK (el mismo idiom que
ya usa `/synthesize`), llama
`usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET()`, cierra. Cache de
**5 minutos** — es un dato que se mueve lento y abrir un turno no es gratis.

Tres degradaciones, todas explícitas y distinguibles:

- `rate_limits_available: false` ⇒ `reason: 'no-subscription'`. Es el caso
  normal de una instalación con `ANTHROPIC_API_KEY` / Bedrock / Vertex: **no es
  un error**, es que el concepto de cupo no aplica. La UI muestra solo el
  bloque de costo, sin barras rotas.
- El método no existe / lanza ⇒ `reason: 'sdk-unsupported'`. El SDK marcó esta
  API como inestable; si un upgrade la cambia, esto es lo que pasa, y el resto
  de la pantalla sigue viva.
- Cualquier otro fallo ⇒ `reason: 'probe-failed'`, con retry al siguiente
  pedido (sin backoff largo — son 5 min de cache de todas formas).

### 4. Rutas del daemon

| Ruta | Devuelve |
|---|---|
| `GET /usage/limits` | `UsageProbe` (cache 5 min) + el último `rate_limit_event` conocido del store de §2, con su `receivedAt` |
| `POST /usage/limits/refresh` | Igual, forzando la sonda |

Auth de bearer como todo lo demás (`authorized()` en `http/server.ts`).

### 5. Agregación app-side — `GET /api/deck/usage`

Owner/admin (`requireDeckUser()`, el mismo gate del resto de `/api/deck/*`).
Junta **las dos fuentes** de la tabla de arriba y las cruza con el cupo:

```ts
{
  limits: UsageProbe & { lastEvent: {...} | null },     // proxy del daemon
  window: { from: string; to: string },                  // 7d por defecto, ?days= override
  totals: {
    costUsdEquivalent: number,
    totalInputTokens: number,      // incl. cache read/creation
    outputTokens: number,
    runs: number,
  },
  byModel:  { model: string; runs: number; costUsdEquivalent: number; ... }[],
  bySource: { source: 'cron'|'business-os'|'telegram'; ... }[],
  byJob:    { jobId: string; runs: number; costUsdEquivalent: number }[],   // solo cron
  coverage: {
    runsWithUsage: number,
    runsWithoutUsage: number,      // ← las 351 de finance-ingest
    erroredRuns: number,
  },
}
```

**`coverage` no es opcional ni un detalle de debug.** Es lo que convierte
"total de la semana" en "piso de la semana, faltan N corridas que fallaron". Sin
ese bloque la pantalla afirma una precisión que los datos no tienen.

### 6. La vista `/deck?view=usage`

Cuatro bloques, en este orden (el orden ES el mensaje):

1. **Cupo** — una barra por ventana disponible (`five_hour`, `seven_day`, y las
   por-modelo si el servidor las manda), con el % y "resetea en X". Color:
   normal < 70%, ámbar 70-90%, rojo > 90%. Si `available: false`, **una frase
   que explique cuál de los tres motivos** (§3), nunca barras vacías al 0%.
2. **Costo-equivalente** — el total de la ventana, con la etiqueta
   *"equivalente a tarifas de API — tu plan es una cuota fija, esto no es un
   cargo"* siempre visible, no en un tooltip.
3. **Quién consume** — tabla ordenable por cron job / agente / modelo. Es el
   bloque que hoy contestaría "finance-ingest se lleva el 90%".
4. **Cobertura** — la nota honesta de §5: cuántas corridas entraron al total y
   cuántas no, con enlace a `/deck?view=logs` para ver las que fallaron.

Más una **tira compacta en el Deck Home**: la barra de 7 días + el costo de la
semana + un enlace a la vista. Es la que hace que el dato se vea sin buscarlo.

`DeckViewId` gana `'usage'`; entra en `ACTIVITY_ITEMS` de `DeckShell.tsx` (el
grupo creado en PRP 25), después de `timeline`.

### 7. El aviso — cron + Telegram

Un job nuevo en `daemon/crons.example.json`, `usage-watch`, cada 30 min:

- Llama `probeUsage()`. Si alguna ventana cruza el umbral (**80% por defecto**,
  configurable por `USAGE_ALERT_THRESHOLD` en el env del daemon), manda un
  mensaje por Telegram con la ventana, el %, y cuándo resetea.
- **Anti-spam, dos reglas**: un aviso por ventana por cruce de umbral (no cada
  30 min mientras siga alto), y se re-arma solo cuando la ventana baja del
  umbral o resetea. El estado vive junto al del scheduler (`DATA_DIR`), mismo
  idiom que `scheduler/state.ts`.
- Independiente de eso, un `rate_limit_event` con `status: 'allowed_warning'` o
  `'rejected'` dispara un aviso inmediato — ese sí sin esperar al cron, porque
  significa que el muro está aquí.

`silent: true`, como los otros jobs de digest, para que no duplique en el hilo
de Automatizaciones.

### 8. i18n

Namespace nuevo `deck.usage.*` en `src/messages/{es,en}.json`: títulos de los 4
bloques, nombres de ventana (`five_hour` → "Últimas 5 horas" / "Last 5 hours"),
los tres motivos de no-disponibilidad, la etiqueta del costo-equivalente, y la
nota de cobertura. `nav.usage` para el rail. `npm run i18n:lint` limpio.

### 9. Documentación

| Archivo | Qué cambia |
|---|---|
| `docs/COMMAND-DECK.md` | Fila nueva en la tabla de vistas + una sección corta explicando por qué el titular es cupo y no dinero |
| `docs/AGENT-SERVER.md` | `GET /usage/limits`, `POST /usage/limits/refresh`, el evento SSE `rate_limit`, y los campos nuevos de `usage` |
| `daemon/README.md` | `rate-limit-store.ts` / `usage-probe.ts` en el layout; el cron `usage-watch`; `USAGE_ALERT_THRESHOLD` |
| `daemon/.env.example` | `USAGE_ALERT_THRESHOLD=80` con su comentario |
| `AGENTS.md` | Una línea en la tabla de "cómo operas cada módulo" |

---

## Trampas que este diseño evita a propósito

- **Llamarle "gastado" a un número que nadie cobró.** Con suscripción, el USD
  del SDK es una equivalencia, no un cargo. Ponerlo de titular convertiría la
  pantalla en desinformación con formato de dashboard.
- **Graficar `inputTokens` a secas.** Ya vimos el ratio 4K/510K. Cualquier
  agregado usa `inputTokens + cacheRead + cacheCreation`.
- **Presentar un total como si fuera completo.** 351 corridas fallidas sin
  usage significan que el total es un piso. El bloque `coverage` lo dice.
- **"No pude preguntar" renderizado como "0%".** Una barra de cupo en cero es
  la mentira más peligrosa de esta pantalla: se lee como "tienes todo el cupo
  libre". Por eso `available: false` cambia el render entero, no el valor.
- **Confundir "no aplica" con "falló".** Una instalación con API key **no
  tiene** cupo — decirle "no se pudo consultar" sería tratar su configuración
  normal como un error.
- **Abrir un turno del SDK en cada carga de página.** Cache de 5 min + la sonda
  nunca en el camino de un turno de chat.
- **Depender de una API que el propio SDK marca como inestable.** Todo el
  bloque de cupo degrada solo; el resto de la vista no depende de él.

## No-goals

- **Pausar crons automáticamente al cruzar el umbral.** Se evaluó y se
  descartó: un `finance-ingest` detenido en silencio puede costar más que el
  límite. Avisar sí, frenar no.
- **Precios por modelo / recalcular costo nosotros.** `total_cost_usd` ya viene
  del SDK. Mantener una tabla de precios propia es garantizar que se desactualice.
- **Presupuestos en dólares.** No aplican a una suscripción. Si algún día esta
  instalación migra a `ANTHROPIC_API_KEY`, ese es otro PRP (y `rate_limits_available`
  ya distingue los dos mundos por sí solo).
- **Atribuir consumo por usuario.** El cupo es de la instalación, no per-persona.
- **Arreglar `finance-ingest`.** Sus 351 fallos son un bug real y aparte; aquí
  solo dejan de ser invisibles.
- **Histórico de cupo.** Solo se persiste el consumo (ya está en Supabase); la
  utilización de las ventanas se muestra en vivo, no se archiva.

---

## Fases

Cada fase: commit + push. PR al final.

1. **Capturar los tokens de cache.** `UsageMeta` + `translate.ts` +
   `UsageBadge` tolerante a su ausencia. Test golden en `translate.test.ts`.
2. **`rate_limit_event`.** `rate-limit-store.ts` + rama en `translate.ts` +
   evento SSE `rate_limit`. Tests.
3. **`usage-probe.ts`.** Sonda + cache 5 min + las tres degradaciones. Test con
   el SDK inyectado (núcleo puro sin `config.js`, patrón `registry-core.ts`).
4. **Rutas del daemon.** `GET /usage/limits`, `POST /usage/limits/refresh`.
5. **`GET /api/deck/usage`.** Agregación de los dos silos + `coverage`.
6. **La vista.** `DeckViewId: 'usage'`, `UsageView` con los 4 bloques, entrada
   en `ACTIVITY_ITEMS`, i18n.
7. **La tira en el Deck Home.**
8. **El aviso.** Cron `usage-watch` + anti-spam + el disparo inmediato por
   `allowed_warning`/`rejected` + `USAGE_ALERT_THRESHOLD`.
9. **Documentación** (los 5 archivos de §9).
10. **Verificación**: `npm run typecheck` (app + daemon), `npm run build`,
    `npm run i18n:lint`, `npm test -w daemon`.

## Verificación

1. Un turno real de chat: el `usage` del SSE trae `cacheReadTokens` > 0 (hoy el
   input aparente es ~15 tokens; con esto debe verse el tamaño real).
2. `GET /usage/limits` en esta instalación (suscripción): `available: true`,
   `subscription_type` poblado, al menos `five_hour` y `seven_day` con
   utilización numérica.
3. Simular API key (`rate_limits_available: false`): la vista muestra solo
   costo, con la frase de "no aplica", sin barras.
4. Matar el daemon: `/api/deck/usage` responde con `limits.available: false`,
   `reason: 'probe-failed'`, y **el bloque de costo sigue funcionando** (sale de
   Supabase, no del daemon).
5. `GET /api/deck/usage?days=7` contra los datos reales: el total debe rondar
   los ~$47 observados y `coverage.runsWithoutUsage` debe reportar las ~351
   corridas fallidas de `finance-ingest`, no esconderlas.
6. Bajar `USAGE_ALERT_THRESHOLD` a 1, correr `usage-watch` a mano
   (`POST /schedule/usage-watch/run`): llega el Telegram. Correrlo otra vez:
   **no** llega un segundo aviso.

## Criterios de aceptación

- La pantalla nunca presenta el costo-equivalente como dinero gastado.
- "No se pudo consultar el cupo", "esta instalación no tiene cupo" y "cupo al
  0%" se ven distintos entre sí.
- Ningún agregado de tokens usa `inputTokens` sin sumar los de cache.
- El total de la ventana declara cuántas corridas quedaron fuera.
- Cruzar el umbral avisa una vez por ventana, no cada 30 minutos.
- Ningún cron se pausa ni se modifica solo.
- `typecheck` (app + daemon), `build`, `i18n:lint` y los tests del daemon limpios.

## Preguntas abiertas

Ninguna bloqueante. Una a confirmar al implementar: si
`usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET()` resulta invocable
**sin** abrir un turno completo del SDK, la fase 3 se simplifica bastante — el
diseño asume el caso caro (turno efímero) porque es el que seguro funciona.
