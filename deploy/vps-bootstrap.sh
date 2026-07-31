#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Business OS — bootstrap de VPS (idempotente).
# Lleva un Linux limpio de cero a "app + daemon corriendo".
#
#   git clone <repo> business-os && cd business-os
#   bash deploy/vps-bootstrap.sh
#
# Requiere: un proyecto Supabase (URL + anon key + service role key) y una
# ANTHROPIC_API_KEY. El script instala Docker, genera secretos, aplica el
# esquema y levanta compose.
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"
ENV_FILE="$REPO_ROOT/.env"

say() { printf '\n\033[1;36m▶ %s\033[0m\n' "$*"; }
ask() { local prompt="$1" var="$2" def="${3:-}"; local val
  if [ -n "$def" ]; then read -rp "$prompt [$def]: " val; val="${val:-$def}"
  else read -rp "$prompt: " val; fi
  printf -v "$var" '%s' "$val"; }

# ── 1. Docker ────────────────────────────────────────────────────────────────
if ! command -v docker >/dev/null 2>&1; then
  say "Instalando Docker…"
  curl -fsSL https://get.docker.com | sh
  systemctl enable --now docker || true
else
  say "Docker ya instalado: $(docker --version)"
fi
if ! docker compose version >/dev/null 2>&1; then
  echo "ERROR: se necesita el plugin 'docker compose' (Docker >= 20.10)." >&2
  exit 1
fi

# ── 2. .env (idempotente: no sobrescribe si ya existe) ───────────────────────
if [ -f "$ENV_FILE" ]; then
  say ".env ya existe — se conserva. Bórralo para regenerar."
else
  say "Generando .env…"
  ask "Supabase URL (https://xxx.supabase.co)" SUPA_URL
  ask "Supabase anon key" SUPA_ANON
  ask "Supabase service role key" SUPA_SERVICE
  ask "Email del dueño (login allowlist)" OWNER_EMAIL
  ask "ANTHROPIC_API_KEY" ANTHROPIC_KEY
  ask "Dominio para TLS (opcional, ej. os.midominio.com)" APP_DOMAIN ""
  ask "TELEGRAM_BOT_TOKEN (opcional)" TG_TOKEN ""
  ask "TELEGRAM_ALLOWED_USER_IDS (opcional, CSV)" TG_IDS ""
  ask "GROQ_API_KEY (opcional, voz→texto)" GROQ ""
  ask "ELEVENLABS_API_KEY (opcional, texto→voz)" EL_KEY ""
  ask "ELEVENLABS_VOICE_ID (opcional)" EL_VOICE ""

  GATEWAY_TOKEN="$(openssl rand -hex 32)"

  # VAPID para push (opcional pero recomendado).
  VAPID_PUB=""; VAPID_PRIV=""
  if command -v npx >/dev/null 2>&1; then
    say "Generando llaves VAPID…"
    VAPID_JSON="$(npx --yes web-push generate-vapid-keys --json 2>/dev/null || true)"
    if [ -n "$VAPID_JSON" ]; then
      VAPID_PUB="$(printf '%s' "$VAPID_JSON" | grep -o '"publicKey":"[^"]*"' | cut -d'"' -f4)"
      VAPID_PRIV="$(printf '%s' "$VAPID_JSON" | grep -o '"privateKey":"[^"]*"' | cut -d'"' -f4)"
    fi
  fi

  cat > "$ENV_FILE" <<EOF
# ── Supabase ─────────────────────────────────────────────────────────────────
NEXT_PUBLIC_SUPABASE_URL=$SUPA_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY=$SUPA_ANON
SUPABASE_SERVICE_ROLE_KEY=$SUPA_SERVICE

# ── Identidad ────────────────────────────────────────────────────────────────
OWNER_EMAIL=$OWNER_EMAIL
NEXT_PUBLIC_SITE_URL=${APP_DOMAIN:+https://$APP_DOMAIN}

# ── App ↔ Daemon ─────────────────────────────────────────────────────────────
OPENCLAW_GATEWAY_TOKEN=$GATEWAY_TOKEN
MISSION_CONTROL_TOKEN=$GATEWAY_TOKEN

# ── Motor del daemon ─────────────────────────────────────────────────────────
ANTHROPIC_API_KEY=$ANTHROPIC_KEY
# Espejo de DEFAULT_MODEL en daemon/src/agent/models.ts — esa es la fuente
# real del default de fábrica (PRP 26), no lo dupliques a mano en otro lado.
AGENT_MODEL=claude-opus-5
AGENT_EFFORT=high
CRON_TZ=America/Mexico_City
DAEMON_TZ=America/Mexico_City
NEXT_PUBLIC_DAEMON_TZ=America/Mexico_City

# ── Push (VAPID) ─────────────────────────────────────────────────────────────
NEXT_PUBLIC_VAPID_PUBLIC_KEY=$VAPID_PUB
VAPID_PRIVATE_KEY=$VAPID_PRIV
VAPID_EMAIL=$OWNER_EMAIL

# ── Telegram + voz (opcional) ────────────────────────────────────────────────
TELEGRAM_BOT_TOKEN=$TG_TOKEN
TELEGRAM_ALLOWED_USER_IDS=$TG_IDS
GROQ_API_KEY=$GROQ
ELEVENLABS_API_KEY=$EL_KEY
ELEVENLABS_VOICE_ID=$EL_VOICE

# ── TLS (opcional) ───────────────────────────────────────────────────────────
APP_DOMAIN=$APP_DOMAIN
EOF
  chmod 600 "$ENV_FILE"
  say ".env creado (chmod 600)."
fi

# ── 3. crons.json (si no existe, copia el ejemplo) ───────────────────────────
if [ ! -f "$REPO_ROOT/daemon/crons.json" ]; then
  cp "$REPO_ROOT/daemon/crons.example.json" "$REPO_ROOT/daemon/crons.json"
  say "daemon/crons.json creado desde el ejemplo."
fi

# ── 4. Esquema de Supabase ───────────────────────────────────────────────────
say "Aplica el esquema de Supabase (una vez):"
echo "    npx supabase link --project-ref <ref> && npx supabase db push"
echo "  (requiere el CLI de Supabase y estar logueado; sáltalo si ya lo hiciste)"

# ── 5. Levantar ──────────────────────────────────────────────────────────────
# shellcheck disable=SC1090
set -a; . "$ENV_FILE"; set +a
if [ -n "${APP_DOMAIN:-}" ]; then
  say "Levantando con TLS (Caddy)…"
  docker compose --profile tls up -d --build
  URL="https://$APP_DOMAIN"
else
  say "Levantando (sin TLS)…"
  docker compose up -d --build
  URL="http://$(hostname -I 2>/dev/null | awk '{print $1}'):3000"
fi

say "Listo. Estado:"
docker compose ps
cat <<EOF

  Siguiente:
  1. Abre $URL y regístrate en /signup con: ${OWNER_EMAIL:-tu OWNER_EMAIL}
  2. Instala la PWA en tu teléfono para push.
  3. (Opcional) Telegram: escribe a tu bot; solo responden los IDs en la allowlist.
  4. Logs:   docker compose logs -f daemon
     Reinicio: docker compose restart daemon   (sesiones y crons sobreviven)
EOF
