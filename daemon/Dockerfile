# Daemon (agente) — node:22-slim (glibc; el Agent SDK lanza un subproceso CLI,
# más seguro que alpine). Corre con tsx directamente (sin paso de build).
# Contexto de build: carpeta daemon/.

FROM node:22-slim AS deps
WORKDIR /daemon
COPY package.json ./
# Instalación autónoma (incluye tsx, que se necesita en runtime).
RUN npm install --no-audit --no-fund

FROM node:22-slim AS runner
WORKDIR /daemon
ENV NODE_ENV=production PORT=3099 DATA_DIR=/data
RUN groupadd -r daemon2 && useradd -r -g daemon2 daemonuser \
    && mkdir -p /data && chown -R daemonuser:daemon2 /data
COPY --from=deps /daemon/node_modules ./node_modules
COPY . .
RUN chown -R daemonuser:daemon2 /daemon
USER daemonuser
EXPOSE 3099
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||3099)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["npx", "tsx", "src/index.ts"]
