# Deploy Business OS on a VPS

The product is two services — the **app** (Next.js dashboard) and the **daemon**
(the agent "brain") — plus a managed **Supabase** project per client. `docker
compose` brings up app + daemon together; Supabase stays in the cloud.

## Connected Actions key

Before deploying Connected Actions, generate a per-installation
`CUSTOM_ACTIONS_ENCRYPTION_KEY` with `openssl rand -base64 32` and add it only
to the app environment. Keep an encrypted offline backup alongside the other
installation secrets. The daemon must not receive this key: it can discover
safe Action definitions but the app alone decrypts and executes Connections.
Loss of the key means existing Connections must be re-entered; do not reuse a
key across customer installations.

## Composio App Connections key

`mcp-app-connections` (`Capabilities → MCP`'s app catalog/connect/action
modal) needs its own per-installation `COMPOSIO_API_KEY`, app environment
only — never shared across customer installations, same custody rule as
`CUSTOM_ACTIONS_ENCRYPTION_KEY`. It reuses `CUSTOM_ACTIONS_ENCRYPTION_KEY`
itself to encrypt each connection's Composio session `url`/`headers` at
rest, so generate that key regardless of whether Connected Actions is used.
**The daemon needs neither key.** Only the app talks to Composio; the
daemon's `GET /api/openclaw/composio-connections` receives already-decrypted
url/headers over the bearer channel, in memory only, never written to disk
(`daemon/README.md`'s "Composio App Connections" section). Without
`COMPOSIO_API_KEY`, the MCP tab renders its existing honest empty state —
absent key, absent feature, no half-built catalog.

## Fast path (a clean Linux VPS, from zero)

```bash
git clone <your-repo> business-os && cd business-os
bash deploy/vps-bootstrap.sh
```

The script (idempotent) installs Docker, interviews you for the required secrets,
generates the shared gateway token (`openssl rand -hex 32`) and VAPID push keys,
writes a `chmod 600` `.env`, seeds `daemon/crons.json`, and runs
`docker compose up -d --build`. It then prints the signup URL.

**Prerequisites you provide:**
- A Supabase project — URL, anon key, service-role key.
- An `ANTHROPIC_API_KEY` (each deployment pays for its own model usage).
- (Optional) a domain pointed at the VPS for TLS, a Telegram bot token +
  allowlisted user IDs, Groq/ElevenLabs keys for voice.

**One manual step the script can't do for you** — apply the database schema
(needs the Supabase CLI logged in):

```bash
npx supabase link --project-ref <ref>
npx supabase db push
```

Then open the app, sign up at `/signup` with your `OWNER_EMAIL` (allowlist-gated).

## What compose runs

| Service | Port | Notes |
|---|---|---|
| `app` | 3000 (published) | Next.js standalone; `CLAUDECLAW_URL=http://daemon:3099` |
| `daemon` | 3099 (internal only) | Agent brain; `ANTHROPIC_API_KEY` scoped here; volume `daemon-data:/data` holds SDK sessions + cron state |
| `caddy` | 80/443 (profile `tls`) | Automatic HTTPS → app, SSE-tuned; needs `APP_DOMAIN` |

State survives restarts: `docker compose restart daemon` keeps web sessions, cron
pause-state, and Telegram session memory (all volume-backed).

With a domain:

```bash
docker compose --profile tls up -d --build
```

## Variant: app on Vercel, daemon on the VPS

Host the Next.js app on Vercel (set the same env vars) and run only the daemon on
the VPS. Point Vercel's `CLAUDECLAW_URL` at the VPS daemon (behind Caddy/TLS).
Mind Vercel's 300s function cap — turns can run to 600s; the recovery path
(`/api/chat/complete` + push + `/chat/live`) covers the gap.

## Variant: Self-host on a personal Laptop / Surface i7 (Cloudflare Tunnel)

Host both `app` and `daemon` on a personal PC or Surface i7 laptop running Windows 11 + WSL2 / Docker Desktop. Connect to your domain via a free **Cloudflare Tunnel** (no open ports or static IP required). See [`docs/SELF-HOSTING-LAPTOP.md`](docs/SELF-HOSTING-LAPTOP.md) for full instructions.


## Operating

```bash
docker compose ps
docker compose logs -f daemon        # structured JSON with turnId/runId
docker compose restart daemon        # sessions + cron state survive
```

Full build blueprints and per-package acceptance criteria: [`PRPs/`](PRPs/).
Daemon internals: [`daemon/README.md`](daemon/README.md).
