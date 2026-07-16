# PRP 06 — Docker, compose, VPS bootstrap, observability hardening

## Goal

`docker compose up` on a clean Linux VPS serves the whole product (app + daemon, optional
TLS via Caddy), with a documented, mostly-automated zero-to-running path a non-expert can
follow to install this for a friend/client. State survives restarts.

## Context

- `next.config.ts` already sets `output: 'standalone'` — the container copies
  `.next/standalone` + `.next/static` + `public` and runs `node server.js`
  (`scripts/prepare-tauri-resources.mjs` demonstrates the exact copy set).
- No Docker/CI tooling exists in the repo today. Supabase stays a managed cloud project
  per client (schema via `npx supabase link && npx supabase db push`).
- SSE through a proxy needs: no buffering (`flush_interval -1` in Caddy), read timeouts
  above the 600s turn cap, and the daemon's 15s keepalives.
- The Agent SDK spawns a CLI subprocess — use `node:22-slim` (glibc) for the daemon
  image, not alpine, unless verified.
- macOS-only leftovers that must NOT be required on the VPS: `gog` CLI (calendar writes
  degrade gracefully without it), `claude` CLI (synthesis falls back TO the daemon, which
  is present), Tauri desktop scripts.

## Files to create / modify

```
Dockerfile                     # app: node:22-alpine multi-stage → standalone runner
daemon/Dockerfile              # node:22-slim, non-root user, HEALTHCHECK /healthz
docker-compose.yml             # services: app, daemon, (caddy profile)
deploy/Caddyfile               # reverse proxy: app + SSE settings (flush_interval -1, timeouts ≥660s)
deploy/vps-bootstrap.sh        # idempotent zero-to-running script
.dockerignore
README.md                      # new "Deploy on a VPS" section
docs/AGENT-SERVER.md           # note the daemon now ships in daemon/
AGENTS.md                      # update repo map + alpha gaps (daemon no longer missing)
```

## Design decisions

1. **compose topology**: `app` (port 3000, `CLAUDECLAW_URL=http://daemon:3099`) +
   `daemon` (port **not published** — internal network only) + optional `caddy` profile
   (80/443, DNS name → app). Volumes: `daemon-data:/data` (sessions.json, cron-state,
   media, **agent-home transcripts** — pin `HOME`/`CLAUDE_CONFIG_DIR`/cwd there so SDK
   sessions survive container recreation); `crons.json` mounted read-only.
2. **Secrets**: single root `.env` consumed via `env_file`; `ANTHROPIC_API_KEY` set only
   on the daemon service; bootstrap `chmod 600 .env`; nothing baked into images.
3. **Resilience**: `restart: unless-stopped`, healthchecks (app `/`, daemon `/healthz`),
   json-file log rotation (`max-size: 10m, max-file: 3`).
4. **`vps-bootstrap.sh`** (idempotent, re-runnable):
   install docker + compose plugin → clone/pull repo → generate `.env` interactively
   (Supabase URL/keys, `OWNER_EMAIL`, `openssl rand -hex 32` gateway token,
   `npx web-push generate-vapid-keys`, optional Telegram/Groq/ElevenLabs keys) →
   `npx supabase link + db push` → `docker compose up -d --build` → print the signup URL
   and post-install checklist (owner signup, Telegram allowlist id, install PWA).
5. **Variant documented**: app on Vercel + daemon-only on the VPS (set `CLAUDECLAW_URL`
   to the VPS, mind the 300s Vercel cap → the PRP-02 recovery path covers it).
6. **Observability hardening**: pino JSON everywhere with `{chatKey, turnId, runId, jobId}`
   correlation; every mission-control callback logs status + body; periodic counters
   (turns, cron runs, injection findings) so `docker logs` answers "is it alive/working".

## Acceptance criteria

- Clean Linux VM: run `deploy/vps-bootstrap.sh` → answer prompts → `docker compose ps` shows app + daemon healthy → owner signs up → chat streams from the daemon container.
- A cron job fires on schedule inside the container; Telegram works from the container.
- `docker compose restart daemon` → web sessions resume, cron pause-state intact, Telegram session memory intact (volume-backed).
- With the caddy profile + a real domain: a 5+ minute turn survives the proxy over HTTPS.
- `docker compose logs daemon` shows structured JSON with turn correlation ids.
- Full rebuild from scratch (`docker compose build --no-cache`) succeeds — no network-dependent surprises baked in.

## Verification

Best on a throwaway VPS (or local Linux VM / WSL2):

```bash
curl -fsSL <repo>/deploy/vps-bootstrap.sh | bash    # or clone first, then run it
docker compose ps && docker compose logs -f daemon
# walk: signup → chat → cron run-now → telegram roundtrip → restart → re-verify
```
