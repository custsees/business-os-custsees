# App Business OS (Next.js) — build standalone, corre node server.js.
# Contexto de build: raíz del repo.

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
# --workspaces=false: instala solo las deps de la app (no el workspace daemon/).
RUN npm ci --workspaces=false || npm install --workspaces=false

FROM node:22-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Variables NEXT_PUBLIC_* se inlinean en build — pásalas como build args si las
# necesitas en el bundle del navegador (Supabase URL/anon key, etc.).
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000
RUN addgroup -S nodejs && adduser -S nextjs -G nodejs
# Salida standalone: server.js autocontenido + estáticos + public.
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
