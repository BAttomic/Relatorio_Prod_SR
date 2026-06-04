# ---- build ----
FROM node:20-alpine AS builder
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# ---- runtime mínimo (~150 MB vs ~500 MB com node_modules completo) ----
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# standalone já inclui as dependências necessárias (pdfjs-dist, etc.)
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

# pastas persistidas via volume no EasyPanel
RUN mkdir -p relatorios dados

EXPOSE 3000
CMD ["node", "server.js"]
