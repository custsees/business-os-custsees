# PRP 25 — Capabilities: una sola casa para lo que la flota PUEDE hacer

> **Status: ✅ IMPLEMENTED (2026-07-30).** Las 10 fases landed en
> `feat/capabilities-hub`. Verificado: `npm run typecheck` (app + daemon),
> `npm run build`, `npm run i18n:lint` limpios, `npm test -w daemon` 118/118.
>
> **Desviaciones del plan, todas deliberadas, encontradas al auditar antes de
> mover código:**
> - **`/ops` no eran dos cosas, eran tres.** Sesiones (tabla `conversations`) y
>   Logs (`ops_events`) — más una tercera copia de Sesiones en la ruta huérfana
>   `/conversations` (nada en la app enlazaba ahí). Se fusionaron en una sola
>   vista **Conversaciones** en `/deck`, conservando la implementación con
>   búsqueda/favoritos/orden (la de `/ops`, estrictamente más capaz).
> - **`/ops` y `/conversations` se volvieron redirects puros**, no solo
>   perdieron un tab — todo su contenido se mudó a `/deck` o `/capabilities`.
> - **Bug de permisos preexistente corregido de paso**: `/cron` y
>   `/conversations` no tenían entrada explícita en `ROUTE_PERMISSIONS`, así
>   que el default de `RouteGuard` (owner-only) podía rebotar a un admin antes
>   de que el `redirect()` de la página corriera. Se agregaron entradas
>   explícitas que hacen match con el destino de cada redirect.
> - **`ComingSoon` se promovió a `shared/` en vez de solo montarse en
>   Capabilities** — Deck dejó de necesitarlo (sus 8 vistas ya renderizan
>   contenido real, la rama de fallback quedó inalcanzable) así que se
>   generalizó (`{title, body}` en vez de `DeckViewId`) y se borró la copia de
>   deck en la misma fase.
> - **El tab Integrations quedó con menos "Configurado" del que el plan
>   preveía.** Al construir Credentials se descubrió que Telegram/Todoist no
>   se podían verificar honestamente desde donde vive `IntegrationsTab` — se
>   volvió atrás a corregir esas dos filas (antes afirmaban "Configurado" sin
>   haber verificado nada) en la misma fase que Credentials, no después.
> - **Un hueco de "quién verifica qué"**: `MapView`'s clic en un nodo de
>   agente/skill navegaba a `?view=agents`/`?view=skills` en `/deck`, que ya
>   no existen. Se corrigió a navegar a `/capabilities?tab=agents|skills` —
>   Skills conserva el deep-link `?item=`, Agents no (su editor real no lo
>   soporta), documentado como reducción honesta de precisión, no un enlace
>   roto.
> - **Limpieza de i18n más profunda de lo planeado**: `deck.library` tenía ~24
>   claves muertas dejadas por `AgentsView`/`CronsView` (delegatesTo,
>   statusRunning, cronPrompt, etc.) que se removieron junto con
>   `ops.page.*`, `settings.tabs.{integrations,agents}` y `settings.ops`.

## Léelo primero: esto es sobre todo una mudanza, no una construcción

Casi todo lo que el dueño pidió **ya existe y funciona** — pero repartido en tres
menús distintos, y en dos de ellos duplicado. El trabajo principal de este PRP es
**consolidar**, no construir. Auditoría contra el código real:

| Tab pedido | Qué existe hoy | Dónde vive hoy | ¿Editable? |
|---|---|---|---|
| **Integrations** | Google Calendar (OAuth real), Web Push, Eventos locales, Telegram, Todoist | `/settings?view=integrations` + parte en `general` | Calendar y Push sí; Telegram/Todoist son env |
| **Skills** | 3 skills (`finance-analyst`, `statement-ingestion`, `local-events-scout`) | disco del daemon (`daemon/skills/*/`), espejo **solo-lectura** en `/deck` → Skills | No desde el navegador |
| **MCP** | **Nada gestionable.** Un servidor in-process `business-os` con 25 tools, hardcodeado en `engine.ts:178`. El campo `mcpServers` existe en el schema de skills (`skills.ts:19`) y **nunca se usa** | — | N/A |
| **Automations** | Crons — **CRUD completo** (`CronJobList`, `/api/cron/*`) | `/ops?view=cron` y `/cron`; espejo **solo-lectura** en `/deck` → Crons | Sí |
| **Credentials** | ~30 env vars de la app + ~24 del daemon + tabla `calendar_oauth_connections` | `.env.local` y `daemon/.env` (disco) + Supabase | Solo OAuth |
| *(extra)* **Agents** | CRUD completo en DB (`/api/settings/agents`) | `/settings?view=agents`; espejo **solo-lectura** en `/deck` → Agents | Sí |

**El problema real que esto resuelve** no es estético: hay **tres superficies que
muestran las mismas tres cosas** (Skills, Agents, Crons) — `/deck` las muestra sin
poder tocarlas, `/settings` deja editar agentes, `/ops` deja editar crons. Nadie
sabe cuál es la buena. Un catálogo que se lee en un lado y se edita en otro es
como se termina editando el que no era.

---

## Decisiones fijadas con el dueño

1. **Capabilities absorbe Skills / Agents / Crons. `/deck` sigue existiendo como
   observatorio.** La línea de corte es **mirar vs. tocar**: Deck se queda con
   Home, Mapa, Sesiones, Timeline, Recall y Proyectos — lo que *observas*.
   Capabilities se queda con lo que *configuras*.
2. **MCP es solo un tab con estado "próximamente".** No se construye gestión de
   servidores MCP externos en este PRP.
3. **Credentials es solo-lectura**: qué está configurado y qué falta, **nunca el
   valor**. No se construye almacenamiento editable de secretos.
4. **Integrations lleva las reales + un backlog marcado "próximamente"**, para
   comunicar dirección de producto sin fingir que algo funciona. Backlog
   aprobado: Gmail, Slack, WhatsApp, Drive, Notion, Shopify.
5. **`/ops` se pliega dentro de `/deck`, NO dentro de Settings** — y
   `/conversations` se fusiona con él. Ver la sección siguiente.

### Por qué `/ops` va a `/deck` y no a Settings

El dueño preguntó si `/ops` debía mudarse a Settings. La respuesta es no, por la
misma línea que ordena todo este PRP:

- **Settings es "lo que configuras"; ops es "lo que pasó".** Un stream de logs
  en vivo dentro de Settings es exactamente el error de categoría que este PRP
  existe para corregir. Contradecir el principio en el mismo PR que lo establece
  es como los principios se vuelven decorativos.
- **Settings lo ve un `member`; `/ops` es owner/admin.** Ya estamos sacando de
  Settings dos tabs gateados por rol (integrations, agents) justo por esa
  fricción; meter un tercero sería ir en reversa.
- **`/deck` ya ES el observatorio** y ya tiene Sesiones, Timeline y Recall.

**`/ops` no es una cosa, son dos** — y una ya estaba duplicada:

| Vista de `/ops` | Lee | Destino |
|---|---|---|
| **Sesiones** (`SessionsMonitor`, `features/activity/`) | tabla `conversations` — historial de chat con favoritos, búsqueda y orden | Se fusiona con `/conversations` en **una sola** vista de Deck |
| **Logs** (`AgentLogs`, `features/ops/hooks/useOpsLogs`) | tabla `ops_events` — eventos de ciclo de vida | Vista nueva de Deck |

**`/conversations` es una ruta huérfana**: lee la MISMA tabla `conversations`
(`useConversations`), no está en `NAV_LINKS`, y **ninguna línea de código en la
app enlaza a ella** — solo se llega escribiendo la URL. Es el tercer espejo del
mismo dato, invisible.

**Fusión decidida**: una sola vista de Deck, conservando la implementación con
**búsqueda, favoritos y orden** (la de `/ops`, que es estrictamente más capaz
que el feed de `/conversations`). El `ConversationFeed`/`ConversationItem` se
borra.

> **Ojo con el nombre.** "Sesiones" queda sobrecargado: `/deck` → Sesiones son
> **sesiones SDK del daemon** (`sdkSessionId`, `agentId`, turnos, reanudables,
> transcripción) y no tienen nada que ver con la tabla `conversations`. Por eso
> la vista nueva se llama **Conversaciones**, no "Sesiones (chat)": dos vistas
> hermanas con el mismo sustantivo y contenido distinto es cómo alguien reporta
> un bug que no existe.

**El rail de `/deck` después** (pierde 3 de library, gana 2 — de 9 vistas a 8):

```
Home
Actividad:  Sesiones · Conversaciones · Logs · Timeline
Explorar:   Mapa · Recall · Proyectos
```

Redirects (las tres son URLs que el dueño tiene en la cabeza o marcadas):
`/ops` → `/deck?view=logs`, `/ops?view=cron` y `/cron` →
`/capabilities?tab=automations`, `/conversations` → `/deck?view=conversations`.

---

## Diseño

### 1. La ruta y el shell

Nueva ruta `/capabilities` (`src/app/(main)/capabilities/page.tsx`), un shell
delgado que importa de `src/features/capabilities/` — misma forma que
`/finanzas` → `FinancesShell` y `/deck` → `DeckShell`.

- `src/lib/permissions.ts`: `'/capabilities': ['owner', 'admin']` — misma postura
  que `/deck`. Expone toda la instalación; un `member` no la ve. Las entradas
  `'/ops'` y `'/conversations'` se retiran del mapa cuando esas rutas se vuelvan
  redirects, junto con el comentario de `/cron` que hoy vive en
  `permissions.ts:8`.
- Tabs horizontales arriba (como el screenshot y como `/settings` ya hace con
  `SettingsTabButton`), no un rail lateral: son 6 destinos cortos, y el rail ya
  es el lenguaje de `/deck` y `/finanzas` para *vistas de datos*, no para
  configuración.
- El tab activo va en la URL (`?tab=`) para que sea enlazable, con el mismo
  patrón de `periodToParam`/`FinancesShell`: un tab desconocido cae al primero
  en vez de renderizar un panel vacío.

**Seis tabs, no cinco.** El screenshot muestra cinco; nosotros agregamos
**Agents** porque tenemos CRUD real de agentes en DB y es la capacidad más
central del producto (la flota). Meterlo bajo Skills sería esconder lo más
importante debajo de lo secundario.

Orden: `Integrations · Skills · Agents · MCP · Automations · Credentials`.

### 2. La barra lateral

Hoy: ocho enlaces en la lista superior (`NAV_LINKS`), y abajo una fila de
**puros iconos** (campana, settings, salir).

Después, siguiendo el screenshot:

```
  [ buscar ⌘K ]
  ─────────────
  Chat
  Deck
  Board
  Canvas
  Cerebro
  Finanzas
  ─────────────      ← bloque inferior, fijo
  ⚙ Capabilities
  📅 Calendario
  👤 Ajustes
  [🔔]        [⏻]    ← la fila de iconos que ya existe, sin campana duplicada
```

- **`Calendar` sale de `NAV_LINKS`** y baja al bloque inferior, como pidió el
  dueño y como se ve en la referencia.
- **`Ops` sale de `NAV_LINKS` y no vuelve**: sus dos vistas se mudan a `/deck`
  (ver "Por qué `/ops` va a `/deck`"), así que la lista de arriba pierde una entrada en vez de ganarla.
- **`Capabilities` entra al bloque inferior**, no a la lista de arriba: no es una
  superficie de trabajo diario, es donde vas a configurar algo.
- **Ajustes pasa de icono a fila con etiqueta** ("Account settings" en la
  referencia). Sigue siendo `/settings`.
- La fila de iconos se queda **solo con campana y cerrar sesión** — hoy tiene
  tres cosas y una de ellas (settings) sube a fila propia.
- El bloque inferior ya tiene `max-h-[min(46vh,22rem)]` y scroll propio; tres
  filas etiquetadas caben, pero **hay que verificarlo en móvil** — es
  exactamente el alto que la referencia usa y el que ya se le apretó una vez.
- Estado colapsado: las tres filas se vuelven iconos centrados, igual que hoy
  hacen los enlaces de arriba (`collapsed ? 'nav-item h-10 w-10 justify-center'`).
- El filtro `canAccessRoute` aplica igual: un `member` ve el bloque inferior con
  **Calendario y Ajustes** nada más, sin un hueco raro donde iba Capabilities.

### 3. Tab **Integrations**

Copia la estructura de la referencia, con contenido honesto:

**Channel Integrations** (cómo te habla el agente) — fila por canal, con estado
real:
- **Telegram** — configurado vía `TELEGRAM_BOT_TOKEN` en el daemon. Estado
  leído, **no** un botón "Connect" que no puede hacer nada desde el navegador.
- **Web Push** — sí es accionable (suscribir/desuscribir); se **mueve** desde
  `settings` general, donde hoy está escondido detrás de `isMobilePwa`.
- **Email** — no existe. Va al backlog, marcado.

**App Integrations** — buscador + categorías + grid de tarjetas:
- **Reales, accionables**: Google Calendar (conectar/desconectar OAuth — se mueve
  tal cual desde `settings`), Eventos locales (`LocalEventsCard`, se mueve),
  Todoist (estado de env + enlace a `docs/TODOIST.md`).
- **Backlog, marcados "próximamente"** y **visiblemente distintos** (opacidad,
  sin botón de acción, badge): Gmail, Slack, WhatsApp, Drive, Notion, Shopify.
  Una tarjeta de backlog **nunca** lleva un botón "Connect" gris que parezca
  desactivado por permisos — lleva un badge que dice que no existe todavía.

> **La trampa que este tab tiene que evitar.** La referencia se ve bien porque
> tiene 40 integraciones reales. Nosotros tenemos cinco. La tentación es llenar
> el grid de logos para que no se vea vacío, y eso convierte la pantalla en una
> promesa. Regla dura: **una tarjeta con botón de acción tiene que hacer algo
> hoy.** Si no, es una tarjeta de backlog y se ve como tal.

### 4. Tab **Skills**

Se **mueve** desde `/deck` → Skills (`SkillsView`, `CatalogToolbar`,
`EmptyCatalog`). Mismo componente, mismo origen de datos
(`/api/deck/overview` → daemon `GET /deck/inventory`), nueva casa.

Muestra por skill: nombre, descripción, categoría, y las tools que equipa.

**Sigue siendo solo lectura, y el tab lo dice.** Los skills son archivos en el
disco del daemon (`daemon/skills/<name>/{skill.json,SKILL.md}`); no hay ruta de
escritura y este PRP no la construye. Una pantalla de catálogo sin botón de
editar y sin explicación se lee como una función rota — una línea que diga
"los skills se editan en el daemon, ver `daemon/README.md`" la convierte en
información.

### 5. Tab **Agents**

Se **mueve** desde `/settings?view=agents` (`AgentsTab` de
`src/features/agents-admin/`). CRUD completo, ya funciona, no se toca la lógica.

El espejo solo-lectura de `/deck` → Agents (`AgentsView`) **se borra**: dos
listas de agentes donde solo una deja editar es precisamente la confusión que
este PRP existe para quitar.

### 6. Tab **MCP** (placeholder honesto)

Sin funcionalidad. El panel explica en dos líneas qué es MCP y dice que
**conectar servidores MCP externos todavía no está disponible**, con el mismo
componente `ComingSoon` que `/deck` ya tiene
(`src/features/deck/components/ComingSoon.tsx`) — se promueve a
`src/shared/components/` para no importar desde deck hacia capabilities.

Una línea de contexto que evita una mentira por omisión: la instalación **sí**
corre un servidor MCP interno (`business-os`, 25 herramientas) que es como el
agente opera el tablero, el calendario y las finanzas; lo que no existe es
**agregar servidores externos**.

### 7. Tab **Automations**

Se **mueve** el CRUD real de crons desde `/ops?view=cron`
(`CronJobList` de `src/features/cron/components`). No se copia: se mueve, y
`/ops` deja de tener el tab de cron.

El espejo solo-lectura de `/deck` → Crons (`CronsView`) **se borra**, misma
razón que Agents.

**`/cron` y `/ops?view=cron` tienen que redirigir**, no dar 404: `/cron` ya es
un redirect a `/ops?view=cron` (`src/app/(main)/cron/page.tsx`) y está
documentado en `permissions.ts:8` — ambos pasan a apuntar a
`/capabilities?tab=automations`. Son URLs que el dueño tiene marcadas. La ruta
`/ops` completa desaparece en la fase 6.

### 8. Tab **Credentials** (solo lectura, y de verdad solo lectura)

Un inventario de credenciales agrupado por lo que enciende, cada una con
**nombre, para qué sirve, si es obligatoria, y si está puesta o no**.

```
Núcleo            SUPABASE_URL ✓   SUPABASE_ANON_KEY ✓   SERVICE_ROLE_KEY ✓   OWNER_EMAIL ✓
Agente            ANTHROPIC_API_KEY ✓   OPENCLAW_GATEWAY_TOKEN ✓   CLAUDECLAW_URL ✓
Notificaciones    VAPID_PUBLIC ✓   VAPID_PRIVATE ✓   VAPID_EMAIL ✗ (opcional)
Calendario        GOOGLE_OAUTH_CLIENT_ID ✓   GOOGLE_OAUTH_CLIENT_SECRET ✓
Telegram          TELEGRAM_BOT_TOKEN ✓   TELEGRAM_ALLOWED_USER_IDS ✓
Voz               GROQ_API_KEY ✗   ELEVENLABS_API_KEY ✗
Cerebro           MEMORY_ROOT ✓
Todoist           TODOIST_API_TOKEN ✗
```

Más las **conexiones OAuth vivas** de `calendar_oauth_connections` (qué cuenta
de Google está conectada en cada slot), que sí son accionables y ya tienen su
ruta (`/api/calendar/oauth/status` y `/disconnect`).

**Reglas de seguridad, no negociables:**

- **La API devuelve `{ key, group, required, set: boolean, source }` y nada
  más.** Nunca el valor, nunca un prefijo, nunca los últimos caracteres. Un
  "sk-ant-…3f9" es suficiente para confirmar cuál llave es, y esta pantalla se
  ve en una laptop compartida.
- Los **nombres** no son secretos (están todos en `.env.example`, versionado);
  lo secreto es el valor. Por eso el tab puede existir sin inventar cifrado.
- Gate **owner/admin**, igual que la ruta.

**El detalle técnico que hay que resolver bien**: la app **no puede leer el env
del daemon** — son dos procesos, posiblemente dos máquinas (`DEPLOY.md`). Así
que:
- Las vars de la app se leen server-side en una ruta nueva
  `GET /api/capabilities/credentials` (nodejs runtime).
- Las del daemon se piden al daemon, con un endpoint nuevo
  `GET /credentials/status` en `daemon/src/http/routes/` que devuelve **la misma
  forma** (booleanos, nunca valores), detrás del bearer que ya se usa.
- **Si el daemon no responde, el bloque del daemon dice "no se pudo consultar",
  NO "faltan todas".** Un daemon caído pintando 12 credenciales en rojo manda a
  buscar el problema al lugar equivocado — que es exactamente el error que este
  repo ya cometió una vez con `latest_close: null` leyéndose como "patrimonio
  cero".

### 9. Qué se borra y qué se queda

| Se borra | Se queda |
|---|---|
| `deck/components/library/SkillsView.tsx` → se mueve | `deck/home/TopSkills.tsx` (widget de uso, es observación) |
| `deck/components/library/AgentsView.tsx` → se borra (duplicado) | `deck/map/` — el grafo sigue mostrando flota y skills como nodos |
| `deck/components/library/CronsView.tsx` → se borra (duplicado) | Todo lo demás de `/deck` |
| `deck/library/{CatalogToolbar,EmptyCatalog}.tsx` → se mueven | `/settings` con general y workspace |
| **La ruta `/ops` entera** → sus 2 vistas se mudan a `/deck` | `ops_events` y la tabla `conversations` — solo cambia quién las pinta |
| **`features/conversations/`** (`ConversationFeed`, `ConversationItem`) → se borra, gana la de `/ops` | `features/ops/hooks/useOpsLogs.ts` — se mueve con la vista |
| Tabs `integrations` y `agents` de `/settings` | |

`DeckViewId` pierde `'skills' | 'agents' | 'crons'`; el rail de `/deck` pierde su
grupo "library".

**Cuidado con el orden**: `/api/deck/overview` sigue siendo el origen del
inventario para el tab de Skills. **No se toca esa ruta** — Capabilities la
consume igual. Renombrarla "porque ya no es solo del deck" es refactor gratis
con riesgo real de romper el Home del deck.

### 10. i18n

Namespace nuevo `capabilities` (título, subtítulo, los 6 tabs, y el contenido de
cada panel), `nav.capabilities`. Se **mueven** claves desde
`settings.integrations.*`, `settings.tabs.*` y `deck.library.*` en vez de
duplicarlas. En `es.json` **y** `en.json`. `npm run i18n:lint` al final.

### 11. Documentación

- **`docs/COMMAND-DECK.md`** — es el doc que más miente después de este cambio:
  documenta Skills/Agents/Crons como parte del Deck. Reescribir esa parte y
  explicar la línea mirar/tocar.
- **`docs/CAPABILITIES.md`** (nuevo) — qué es cada tab, qué es real y qué es
  backlog, y la postura de Credentials (por qué nunca muestra valores).
- **`AGENTS.md`** — la lista de superficies (`/chat`, `/deck`, `/board`…) gana
  `/capabilities`.
- **`README.md`** — misma lista.
- **`src/shared/components/SidebarNav.tsx`** — el comentario de `NAV_LINKS`
  explica hoy por qué Ops vive en dos lados; actualizarlo para el bloque inferior.

---

## Trampas que este diseño evita a propósito

- **Ninguna tarjeta con botón de acción que no haga algo hoy.** Backlog se ve
  como backlog.
- **Credentials nunca devuelve un valor**, ni truncado. Y un daemon caído se
  reporta como "no se pudo consultar", no como "todo falta".
- **Nada se duplica: se mueve.** Si al terminar quedan dos listas de crons —o
  dos de conversaciones— el PRP falló en su objetivo principal.
- **"Sesiones" y "Conversaciones" no se confunden.** Son datos distintos
  (runtime del daemon vs. tabla `conversations`) y llevan nombres distintos.
- **Las URLs viejas redirigen.** `/cron` y `/ops?view=cron` están en `permissions.ts`
  y en la cabeza del dueño.
- **`/deck` no se rompe.** Home y Map siguen leyendo skills del mismo inventario.

## No-goals (explícitos)

- **Sin gestión de servidores MCP externos.** El tab es un placeholder.
- **Sin secretos editables desde el navegador.** Requiere cifrado en reposo,
  rotación, y que app y daemon lean de ahí en vez de `.env` — es un cambio de
  arquitectura de seguridad, no una pantalla.
- **Sin integraciones nuevas construidas.** Gmail/Slack/WhatsApp/Drive/Notion/
  Shopify son tarjetas de backlog, cero código de integración.
- **Sin editar skills desde el navegador.** Siguen siendo archivos del daemon.
- **Sin borrar `/deck` ni `/settings`** — ambos siguen; Settings queda más chico,
  Deck cambia de forma pero no de propósito. (`/ops` y `/conversations` sí
  desaparecen como rutas, pero su contenido no: se muda a Deck.)
- **Sin rediseñar `AgentLogs` ni `SessionsMonitor`.** Se mudan tal cual; una
  mudanza que además reescribe es una mudanza que no se puede verificar contra
  `main`.
- **Sin tocar `/api/deck/overview`** ni el contrato `GET /deck/inventory`.

## Fases

1. **Ruta + shell + tabs vacíos** con la URL enlazable, y `permissions.ts`.
2. **Barra lateral**: Calendar baja, Capabilities entra, Ajustes se vuelve fila
   etiquetada. Verificar colapsado y móvil.
3. **Integrations**: mover Google Calendar, Push y Eventos locales; construir el
   grid con buscador/categorías; agregar el backlog marcado.
4. **Skills + Agents**: mover `SkillsView` desde deck y `AgentsTab` desde
   settings; borrar los espejos `AgentsView`/`CronsView` del deck.
5. **Automations**: mover `CronJobList`; redirigir `/cron` y `/ops?view=cron`.
6. **`/ops` → `/deck`**: mover `AgentLogs` + `useOpsLogs` como vista `logs`;
   mover `SessionsMonitor` como vista `conversations`; borrar
   `features/conversations/`; reagrupar el rail del deck (Actividad /
   Explorar); redirigir `/ops` y `/conversations`; quitar `Ops` de `NAV_LINKS`.
7. **Credentials**: `GET /api/capabilities/credentials` + endpoint nuevo en el
   daemon + la vista, con el manejo del daemon-caído.
8. **MCP**: promover `ComingSoon` a `shared/` y montar el placeholder.
9. **Limpieza**: `DeckViewId`, rail del deck, tabs de settings, i18n (es/en),
   `docs/COMMAND-DECK.md`, `docs/CAPABILITIES.md`, `AGENTS.md`, `README.md`.
10. **Verificación**: `npm run typecheck` (app + daemon), `npm run build`,
   `npm run i18n:lint`, `npm test -w daemon`.

## Criterios de aceptación

- `/capabilities` abre con seis tabs, el tab activo vive en la URL y un `?tab=`
  desconocido cae al primero sin pantalla en blanco.
- La barra lateral muestra Capabilities, Calendario y Ajustes en el bloque
  inferior, etiquetados, y se ven bien colapsada y en móvil.
- Un `member` no ve Capabilities y el bloque inferior no queda con un hueco.
- **No queda ninguna función duplicada**: una sola lista de crons, una sola de
  agentes, una sola de skills, **y una sola de conversaciones** en toda la app.
- `/cron` y `/ops?view=cron` redirigen a `/capabilities?tab=automations`;
  `/ops` a `/deck?view=logs`; `/conversations` a `/deck?view=conversations`.
  Ninguna da 404.
- La vista de Conversaciones conserva **búsqueda, favoritos y orden** (lo que
  hoy tiene `/ops`), no el feed más pobre de `/conversations`.
- Deck tiene **Sesiones** y **Conversaciones** como vistas distintas y
  claramente nombradas: la primera son sesiones SDK del daemon, la segunda la
  tabla `conversations`.
- Credentials nunca devuelve un valor de credencial en la respuesta HTTP
  (verificable leyendo la respuesta cruda), y con el daemon apagado reporta
  "no se pudo consultar" en vez de marcar todo como faltante.
- Ninguna tarjeta de integración con botón de acción que no funcione hoy.
- `/deck` sigue funcionando: Home, Mapa, Sesiones, Timeline, Recall, Proyectos.
- `typecheck` (app + daemon), `build`, `i18n:lint` y los tests del daemon,
  limpios.

## Preguntas abiertas

Ninguna: las cuatro decisiones de alcance, el destino de `/ops` y el backlog de
integraciones quedaron cerrados con el dueño antes de escribir esto.
