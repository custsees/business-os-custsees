# business-os-new

**Un sistema operativo de negocio agéntico, white-label.** Clónalo, conéctale TUS
credenciales y TU agente, y opera tu negocio hablándole a tu copiloto — la UI
existe para mirar, no para clickear.

> **Estado: alpha (jul 2026).** El build de Next.js pasa verde y no hay credenciales ni datos personales en el código. Lo que falta por endurecer antes de producción: la migración bootstrap (`supabase db push`) contra un proyecto Supabase **virgen** no está probada end-to-end, y el empaquetado desktop (Tauri `cargo build`) tampoco. Trátalo como base de referencia, no como producto llave-en-mano.

Stack: **Next.js (App Router) + Supabase + Tailwind v4 + Tauri** (desktop opcional).
Diseño: sistema **Titaniumorphism** (elevación tipo Stripe + glass tipo Apple + profundidad tipo Linear).

---

## Filosofía: AI-first (la UI es espejo, no cabina)

Toda superficie de esta app se opera **hablándole al agente**, no llenando
formularios. La regla de diseño es: *"¿puedo operar esto solo hablándole a mi
agente?"*. Si una acción exige aprender botones, está mal diseñada — ese trabajo
es del agente; la pantalla queda de espejo para ver y entender.

En la práctica:

- **Crear/editar tareas** → botón "Pedir al agente" (abre el chat con el draft listo) o díselo directo en el chat. El agente escribe vía `/api/openclaw/action`.
- **Agendar** → se lo pides al agente; él escribe por el bridge de calendario (Google + espejo local en un movimiento).
- **El board, el calendario y el canvas** → espejos. Los ves, los recorres; las acciones van por conversación.

## Módulos

| Módulo | Ruta | Qué hace |
|--------|------|----------|
| **Chat** | `/chat` | La cabina real: chat streaming (SSE) con tu agente/daemon, tool-calls visibles, TODOs en vivo, preguntas interactivas tocables, audio |
| **Command Deck** | `/deck` | El observatorio de tu flota: sesiones (con transcript + reanudar), conversaciones, logs, proyectos, timeline y Recall (búsqueda + preguntas en lenguaje natural sobre tu historial completo). Solo owner/admin. Ver [`docs/COMMAND-DECK.md`](docs/COMMAND-DECK.md) |
| **Capabilities** | `/capabilities` | Dónde configuras lo que la flota puede hacer: Integrations, Skills (catálogo), Agents (alta/edición), MCP, Automations (crons) y Credentials (qué está configurado, nunca el valor). Solo owner/admin. Ver [`docs/CAPABILITIES.md`](docs/CAPABILITIES.md) |
| **Command Center / Live (voz)** | `/chat` (tab Live) | HUD de voz: orbe, waveform, wake word ("Oye <tu agente>"), STT (Groq Whisper), TTS (daemon o ElevenLabs), push-to-talk con ESPACIO. `/command-center` redirige aquí |
| **Board** | `/board` | Kanban + lista de tareas con prioridades, labels, assignees, horizonte día/semana/mes y **proyectos** (agrupar/filtrar/cerrar con métricas — `docs/PROJECTS.md`) |
| **Calendar** | `/calendar` | Calendario con espejo de Google Calendar + capa de crons proyectados sobre el timeline |
| **Canvas** | `/draw3` | Whiteboard colaborativo (motor v3): shapes, conectores, comentarios, presencia, API agéntica |
| **Notificaciones** | global | Web push (VAPID) — el agente te avisa al teléfono aunque la app esté cerrada |
| **Search** | `Cmd+K` | Búsqueda global: tareas, documentos, actividades, mensajes (con soporte offline) |
| **Settings** | `/settings` | Perfil, push, atajos, tema, **idioma** (es/en, ver [`docs/I18N.md`](docs/I18N.md)) |
| **Artificial Brain** | `/segundo-cerebro` | Segundo cerebro: Neuronas (grafo de tu conocimiento curado + síntesis) + Acciones (actividad y costo de tus crons). Ver [`docs/ARTIFICIAL-BRAIN.md`](docs/ARTIFICIAL-BRAIN.md) |
| **Finanzas** | `/finanzas` | Finanzas familiares AI-first, con dos puertas de entrada: le HABLAS a tu agente, o le sueltas el **PDF del estado de cuenta** (banco, tarjeta, inversion, hipoteca, credito de auto) y el agente lo convierte en movimientos. La UI es espejo de solo lectura, navegada por rieles: resumen, movimientos, documentos, balance, cierres y cobros fijos. Se puede **apagar por instalacion** y su moneda base es configurable. Ver [`docs/FINANCES.md`](docs/FINANCES.md) |
| **Autonomía** | `/autonomia` | Tablero en vivo de migración de procesos manuales a autónomos para negocios. Ver [`docs/AUTONOMY-MAP.md`](docs/AUTONOMY-MAP.md) |

Todo corre también **offline-first** en la desktop (Tauri): snapshot local +
sync al reconectar.

---

## Setup

### Requisitos

- Node.js 22+
- Un proyecto [Supabase](https://supabase.com) (free tier alcanza)
- Una `ANTHROPIC_API_KEY` para el daemon incluido (`daemon/`), o un perfil local `ant auth login`
- Opcional: cliente OAuth de Google Cloud para calendario (sin CLI — ver "Integración: CALENDARIO"), Rust/Tauri para la desktop, Docker para desplegar con `docker compose`

### Instalación

```bash
git clone <tu-fork> && cd business-os-new
npm install
cp .env.example .env.local   # y llénalo (ver abajo)
npm run dev                  # http://localhost:3000
```

Build de producción: `npm run build && npm start`. Deploy: cualquier host de
Next.js (Vercel funciona out-of-the-box; setea las mismas env vars).

**Producto completo (app + daemon) en un VPS:** `docker compose up -d --build`,
o desde cero con `bash deploy/vps-bootstrap.sh` (instala Docker, genera secretos,
levanta todo). Ver [`DEPLOY.md`](DEPLOY.md).

**¿Vas a reusar este repo para varias familias/empresas?** Trátalo como
template, no como una instalación más — nunca le metas secretos ni
`agents.json`/`crons.json` reales de un cliente. Estrategia completa (clon
directo vs. fork por cliente, checklist por instalación, cómo jalar mejoras
del framework después) en [`docs/MULTI-DEPLOYMENT.md`](docs/MULTI-DEPLOYMENT.md).

### Base de datos (Supabase)

1. Crea un proyecto en Supabase y copia URL + anon key + service-role key al `.env.local`.
2. Aplica las migraciones (crean TODO el esquema: perfiles, tareas, chat, canvas, calendario, push):

```bash
npx supabase link --project-ref <tu-project-ref>
npx supabase db push
```

3. Crea tu usuario: arranca la app, entra a `/signup` con el email que pusiste
   en `OWNER_EMAIL`. El trigger `handle_new_user` crea tu profile; el rol lo
   define tu env (`OWNER_EMAIL` → owner).

**El modelo de datos es UN proyecto Supabase** (la BD de la app: tareas, chat,
canvas, calendario). Si tu negocio tiene su PROPIA base (ventas, usuarios,
métricas), el patrón de la casa es conectarla como **segundo proyecto
server-only**: crea un cliente con env vars propias usadas solo en API routes
(nunca en el cliente) y construye tus módulos de analytics encima. El core no
lo necesita.

### `.env.example`, variable por variable

El archivo [.env.example](.env.example) está comentado línea por línea. Resumen:

| Variable | Requerida | Qué es |
|----------|-----------|--------|
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ | URL de tu proyecto Supabase (`https://xxx.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ | Anon/publishable key (cliente browser) |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ | Service-role key (solo server; potencia las API routes) |
| `OWNER_EMAIL` | ✅ | Email del dueño (login gate + rol owner) |
| `ADMIN_EMAILS` | — | CSV de emails con rol admin |
| `NEXT_PUBLIC_OWNER_NAME` | — | Tu nombre (se usa en la desktop y el perfil local) |
| `NEXT_PUBLIC_AGENT_NAME` | — | Nombre de TU agente (header del chat, push, wake word). Default: `Agent` |
| `NEXT_PUBLIC_SITE_URL` | — | URL canónica del deploy (links de reset de password) |
| `CLAUDECLAW_URL` | — | URL del daemon del agente. Default `http://localhost:3099` |
| `OPENCLAW_GATEWAY_TOKEN` | — | Token compartido app ↔ daemon (ambas direcciones) |
| `CUSTOM_ACTIONS_ENCRYPTION_KEY` | — | Clave base64 de 32 bytes para cifrar Connections de Connected Actions; genera con `openssl rand -base64 32` y respáldala fuera del repo. |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_EMAIL` | — | Web push. Genera el par con `npx web-push generate-vapid-keys` |
| `GROQ_API_KEY` | — | STT (voz → texto) del chat y el HUD Live |
| `ELEVENLABS_API_KEY` / `COMMAND_TTS_VOICE` / `COMMAND_TTS_MODEL` | — | TTS rápido del HUD Live (si no, usa el TTS del daemon) |
| `NEXOS_API_KEY` | — | Auto-título de conversaciones (opcional) |
| `GOOGLE_OAUTH_CLIENT_ID` / `GOOGLE_OAUTH_CLIENT_SECRET` | — | Cliente OAuth "Web application" de Google Cloud (una vez por instalación); las cuentas se conectan desde Ajustes → Google Calendar |
| `OBJECTIVE_CALENDAR_ID` | — | Calendario opcional de "objetivo del día" |
| `OWNER_PROFILE_ID` | — | UUID de tu profile (attribution de escrituras del agente en canvas/sync) |
| `MEMORY_ROOT` | — | (Artificial Brain · Neuronas) Ruta a TU carpeta de markdown curado (con `.claude/memory`/`.claude/knowledge`). Vacío por default: la sala muestra estado vacío honesto |
| `FINANCE_TZ` | — | Zona horaria del "hoy" de finanzas (default `America/Mexico_City`) |
| `TODOIST_API_TOKEN` | — | Token de Todoist para el sync del board (script en `integrations/`) |

Sin las opcionales, la feature correspondiente se degrada con gracia (la app
sigue corriendo).

### Connected Actions encryption key

`CUSTOM_ACTIONS_ENCRYPTION_KEY` belongs to one installation only. Generate it
with `openssl rand -base64 32`, store it in the app environment (never in the
daemon), and retain a protected backup. Losing the key makes existing encrypted
Connections unrecoverable; do not “rotate” it by overwriting the value until a
supported re-encryption migration exists. The daemon receives only a safe
Action catalog and cannot decrypt or reconstruct a Connection.

---

## Integración: el AGENTE/daemon (el cerebro)

El chat no llama a ningún LLM directamente: **proxya a un daemon** que corre en
tu máquina (o servidor) y que es dueño del loop agéntico.

> **El daemon ahora vive en este repo** (`daemon/`): un proceso Node/TypeScript
> con el **Claude Agent SDK** que implementa el contrato de abajo — chat
> streaming, scheduler de crons, canal de Telegram, voz, y las herramientas que
> operan el board/calendario/finanzas. Arráncalo con `npm run dev -w daemon`, o
> despliega todo el producto con `docker compose up` (ver [`DEPLOY.md`](DEPLOY.md)
> y [`daemon/README.md`](daemon/README.md)). Los blueprints por paquete de
> trabajo están en [`PRPs/`](PRPs/). Puedes seguir trayendo tu propio daemon;
> este es el default listo para usar.

### Contrato app → daemon (todas con `Authorization: Bearer $OPENCLAW_GATEWAY_TOKEN`)

| Endpoint del daemon | Lo usa | Para |
|---------------------|--------|------|
| `POST /chat/stream` | `/api/chat/stream` | El turno principal. Body: `{message, turnId, chatSessionId, sdkSessionId, effort, audioUrl, imageUrl, context}`. Responde **SSE** (eventos de texto, tool-calls, TODOs, preguntas) |
| `POST /chat` y `POST /newchat` | `/api/chat` | Turno no-streaming / nueva sesión |
| `POST /chat/ack` | `/api/chat/ack` | El cliente confirma que recibió el turno (el daemon salta el push) |
| `POST /chat/answer` | `/api/chat/answer` | Responde una pregunta interactiva (AskUserQuestion) |
| `POST /chat/interrupt` | `/api/chat/interrupt` | Interrumpe el turno en curso |
| `POST /chat/live` | `/api/chat/live` | Turno del HUD de voz |
| `GET /sessions`, `GET /sessions/:id/messages` | `/api/chat/sessions*` | Historial de sesiones del SDK |
| `GET /model`, `GET /models`, `GET /efforts` | `/api/chat/*` | Selector de modelo/esfuerzo del header |
| `POST /tts` | `/api/chat/tts` | TTS default (ej. Kokoro local) |
| Scheduler HTTP (list/run/pause/resume) | `/api/cron*` | El monitor de crons |

### Contrato daemon → app (webhooks, mismo bearer)

| Endpoint de la app | Para |
|--------------------|------|
| `POST /api/openclaw/event` | Bus de eventos: lifecycle de agentes, actividades, watchdogs → tasks/activities/push |
| `POST /api/openclaw/action` | Herramienta del agente: `create_task`, `update_task`, `query_tasks`, `create_project`, `query_projects`, `update_project`, `log_activity`… (así el agente OPERA el board) |
| `POST /api/chat/complete` | Fin de turno: persiste el mensaje y manda push si el cliente se desconectó a media respuesta |
| `POST /api/calendar/agent` | La pluma del calendario (ver abajo) |
| `POST /api/notifications/send` | Push directo a tus dispositivos |

### Usar el daemon incluido (camino rápido)

1. Genera un token: `openssl rand -hex 32` → ponlo como `OPENCLAW_GATEWAY_TOKEN`
   en el `.env.local` de la app **y** en `daemon/.env`.
2. En `daemon/.env` pon tu `ANTHROPIC_API_KEY` (cada despliegue paga su uso; sin
   ella, el SDK usa un perfil local de `ant auth login`).
3. `npm run dev -w daemon` (daemon en `:3099`) + `npm run dev` (app en `:3000`).
   `CLAUDECLAW_URL` ya apunta a `:3099` por default.
4. Para móvil, apunta `CLAUDECLAW_URL` a un túnel (ngrok/cloudflared) hacia el
   daemon; o despliega todo en un VPS con `bash deploy/vps-bootstrap.sh`.

### Conectar TU propio agente (alternativa)

1. Mismo token compartido en la app y en tu daemon.
2. Apunta `CLAUDECLAW_URL` al host de tu daemon.
3. Implementa como mínimo `POST /chat/stream` (SSE). Con eso ya tienes chat.
   Todo lo demás es progresivo: `/sessions` para historial, el scheduler para
   crons, `POST /api/openclaw/action` para que el agente cree tareas.
4. Dale a tu agente el token y las URLs de los webhooks para que escriba
   tareas/eventos/push en la app.

---

## Integración: CALENDARIO (Google via OAuth + espejo)

### El modelo del espejo

```
   ESCRIBIR:  Agente/UI ──► /api/calendar/agent ──► Google Calendar API ──► Google Calendar
                                   │
                                   └──► espejo calendar_events (Supabase)  ← la app LEE de aquí
   Google ──► (sync) ──► espejo        Apple Calendar/iPhone se suscribe a Google
```

- **La app lee SIEMPRE del espejo** (`calendar_events` en Supabase): instantáneo, offline-friendly.
- **Las escrituras van por UNA pluma**: `/api/calendar/agent`, que escribe en
  Google **y** actualiza el espejo en el mismo movimiento. Nunca escribas a
  Google por fuera (dejarías el espejo stale hasta el siguiente sync).
- Apple Calendar / el widget del iPhone se suscriben a Google, así que heredan
  todo sin integración extra.

### Paso a paso

1. **Conecta tu cuenta de Google** — sin CLI, sin terminal:
   **Ajustes (owner/admin) → Google Calendar → Conectar**, aprueba el consentimiento
   de Google. Necesita un cliente OAuth de Google Cloud configurado una vez por
   instalación — ver `docs/CALENDAR-AND-CRONS.md` → "Setting up the Google Cloud
   OAuth client" (`GOOGLE_OAUTH_CLIENT_ID`/`GOOGLE_OAUTH_CLIENT_SECRET` en `.env.local`).
   ⚠️ Si el consent screen de tu app OAuth está en modo "Testing", el token expira
   cada 7 días — pásalo a "Producción", o reconecta desde Ajustes cuando expire.
2. **Sincroniza el espejo**: abre `/calendar` y dale sync, o
   ```bash
   python3 integrations/calendar/agent-event.py sync
   ```
3. **Escrituras del agente**: dale a tu agente el script
   [`integrations/calendar/agent-event.py`](integrations/calendar/agent-event.py)
   como SU pluma de calendario:
   ```bash
   export OPENCLAW_GATEWAY_TOKEN=...   # el mismo token compartido
   python3 integrations/calendar/agent-event.py create \
     --calendar primary --title "Deep Work" \
     --start 2026-08-01T09:00:00-06:00 --end 2026-08-01T13:00:00-06:00
   ```
   El script intenta primero la desktop (`:3218`) y luego el dev server
   (`:3000`); configúralo con `BUSINESS_OS_URL` si tu app vive en otra parte.
   Soporta `create/update/delete/query/sync`, eventos all-day, recurrencia
   (`--rrule`) y link a tareas (`--task-id` → el evento aparece ligado en el board).

---

## Integración: TODOIST (sync bidireccional gated por label)

### El modelo

- Vives tus tareas donde quieras (Todoist en el teléfono, el board en la app):
  **un label es el interruptor de sync**. Solo las tareas con el label
  (`TODOIST_SYNC_LABEL`, default `business-os`) cruzan de un lado al otro.
- Board → Todoist: título, prioridad, labels, vencimiento. Todoist → Board:
  igual, asignadas a tu profile. **Completar en cualquier lado cierra el otro.**
- El link es doble: `tasks.todoist_id` en la BD + marcador `mc:<uuid>` en la
  descripción del task de Todoist.

### Paso a paso

1. Token de Todoist: *Settings → Integrations → Developer → API token* →
   `TODOIST_API_TOKEN`.
2. Prueba una corrida manual:
   ```bash
   export TODOIST_API_TOKEN=... NEXT_PUBLIC_SUPABASE_URL=... \
          SUPABASE_SERVICE_ROLE_KEY=... OWNER_PROFILE_ID=...
   python3 integrations/todoist/sync.py
   # → {"mc_to_td_created": 1, "td_to_mc_created": 0, ...}
   ```
3. Déjalo corriendo cada 5 min: edita e instala
   [`integrations/todoist/com.businessos.todoist-sync.plist`](integrations/todoist/com.businessos.todoist-sync.plist)
   (launchd, macOS) o el cron equivalente en Linux (instrucciones dentro del archivo).
4. Ponle el label a una tarea (en cualquiera de los dos lados) y en ≤5 min está
   en el otro. `due_at` en el board = vencimiento en Todoist y viceversa.

---

## Documentación profunda (`docs/`)

Guías por integración, con contratos y ejemplos:

- [`docs/AGENT-SERVER.md`](docs/AGENT-SERVER.md) — el contrato HTTP app ↔ agente/daemon (chat SSE, `/api/openclaw/*`, push).
- [`docs/CALENDAR-AND-CRONS.md`](docs/CALENDAR-AND-CRONS.md) — calendario (espejo Google + OAuth) y el monitor de crons / Cron Lens.
- [`docs/TODOIST.md`](docs/TODOIST.md) — sync bidireccional del board con Todoist, gated por label.
- [`docs/CANVAS.md`](docs/CANVAS.md) — el canvas `/draw3` y su API agéntica de ops (cómo un agente dibuja/edita).
- [`docs/ARTIFICIAL-BRAIN.md`](docs/ARTIFICIAL-BRAIN.md) — el segundo cerebro: las salas, `MEMORY_ROOT`, y el contrato de Plasticidad/Metabolismo.
- [`docs/FINANCES.md`](docs/FINANCES.md) — finanzas familiares: schema, el pipeline de ingesta de estados de cuenta (PDF -> markdown -> ledger), contrato del API, la capa de insights, y **una seccion de "que sale de esta instalacion"** con a donde viaja la informacion de tu banco.
- [`docs/I18N.md`](docs/I18N.md) — la app es bilingüe (es/en) vía `next-intl`: cómo agregar un string o un idioma nuevo, y el guard `npm run i18n:lint`.

## Desktop (Tauri, opcional)

La app de escritorio es una **shell nativa de Tauri** (Rust + WebView del SO) que
**no carga tu deploy web**: empaqueta y arranca **su propio servidor Next.js
standalone** dentro del `.app`, y la ventana apunta a ese servidor en localhost.
Es una copia offline-first del producto que corre 100% en la máquina.

### Cómo funciona por dentro

```
  ┌─ business-os-new.app (Tauri) ─────────────────────────────┐
  │  1. lanza el Next.js standalone empaquetado (resources/next)│
  │     en http://localhost:3218   (BUSINESS_OS_DESKTOP_PORT)  │
  │  2. abre una ventana WebView apuntada a ese localhost      │
  │  3. las API routes corren server-side DENTRO del .app      │
  └───────────────┬───────────────────────────────────────────┘
                  │  server-side (service role) → Supabase / daemon
                  ▼
        Supabase (datos)   +   daemon en :3099 (chat, si está arriba)
```

- **Build empaquetado, no tu web.** `tauri.conf.json` define
  `beforeBuildCommand: npm run build && …prepare-tauri-resources.mjs`, mete el
  output standalone de Next en `resources/next`, y la ventana se crea apuntada a
  `http://localhost:<BUSINESS_OS_DESKTOP_PORT>` (default **3218**). El launcher
  arranca ese Next embebido al abrir la app. Por eso **web deploy y desktop son
  builds SEPARADOS**: cambiar código no toca la `.app` instalada hasta que la
  reinstalas.
- **Sin sesión de browser → auto-login como owner.** La desktop no tiene cookies
  de Supabase Auth. Se identifica sola como el dueño (`NEXT_PUBLIC_OWNER_NAME` /
  `OWNER_EMAIL`) mediante el bypass local `BUSINESS_OS_DESKTOP_EMBED=1`, que **solo
  aplica en localhost**. Todo el acceso a datos va por **API routes server-side**
  usando `SUPABASE_SERVICE_ROLE_KEY` — que vive en el `.env.local` que el launcher
  lee al arrancar. (Nunca hay `supabase.from()` desde el cliente en la desktop: el
  service role no debe tocar el browser.)
- **Offline-first.** Guarda un snapshot local y sincroniza al reconectar
  (local-first sync). El chat requiere que el daemon esté accesible; los espejos
  (board, calendario, canvas) se ven aun sin red.

### Comandos

```bash
npm run desktop:dev       # desarrollo (tauri dev; Next en :3000)
npm run desktop:install   # build + instala business-os-new.app en ~/Applications (macOS)
npm run desktop:open      # abre la .app instalada
npm run desktop:logs      # tail del log del server embebido
```

`desktop:install` hace todo el flujo: `tauri build` del bundle → copia
`business-os-new.app` a `~/Applications` (reemplazando la anterior) → la abre →
espera a que el server local responda en `:3218`. Si es la primera vez necesitas
la toolchain de **Rust/Tauri** instalada (`npm run desktop:info` diagnostica).

> ⚠️ **La `.app` instalada corre un build viejo hasta que reinstalas**
> (`npm run desktop:install`). Cerrar y volver a abrir NO la actualiza — el código
> nuevo solo entra con un rebuild+reinstall.

> **Estado:** el empaquetado desktop (`cargo build` / `tauri build`) aún **no está
> verificado en una máquina limpia** (ver "Known alpha gaps" en `AGENTS.md`).
> Actualmente solo hay flujo de instalación para **macOS**
> (`scripts/desktop-install.mjs` copia a `~/Applications`); Windows/Linux
> requieren empaquetar con `npm run desktop:bundle` y distribuir el instalador
> nativo correspondiente.

## PWA / móvil

La app es instalable como PWA (manifest + service worker incluidos). Con las
VAPID keys configuradas, el agente te manda push al teléfono (iOS: agrega la
app a la pantalla de inicio primero). Para usar el chat desde el teléfono
contra un daemon en tu máquina, apunta `CLAUDECLAW_URL` a un túnel.

## Mantenerlo encendido (Windows)

Para que la app y el daemon arranquen solos después de reiniciar (en vez de
correr `npm run dev` a mano cada vez): `npm run keepalive:register` — build
de producción + dos tareas de Task Scheduler con reinicio automático. Ver
[`scripts/keepalive/README.md`](scripts/keepalive/README.md). macOS/Linux:
no hecho todavía (`launchd`/`systemd --user` serían el equivalente).

## Comandos

```bash
npm run dev              # dev server (Turbopack)
npm run build            # build de producción
npm run typecheck        # TypeScript
npm run i18n:lint        # guard contra strings de UI hardcodeados (ver docs/I18N.md)
npm run desktop:install  # desktop app (macOS)
npm run keepalive:register    # Windows: auto-arranque + auto-restart (ver arriba)
```

`typecheck`, `i18n:lint` y `build` corren en CI en cada push/PR a `main`
([`.github/workflows/ci.yml`](.github/workflows/ci.yml)).

## Licencia / origen

White-label derivado de un dashboard operativo real. Cámbiale el nombre, el
logo (`Bot` de lucide — busca `BrandMark`) y hazlo tuyo.
