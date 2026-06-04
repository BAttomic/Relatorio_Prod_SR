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

# standalone já inclui as dependências rastreadas
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

# pdfjs-dist usa pdf.worker.mjs via importação dinâmica — o rastreador
# estático não o detecta; copia o pacote completo como garantia.
COPY --from=builder /app/node_modules/pdfjs-dist ./node_modules/pdfjs-dist

# pastas persistidas via volume no EasyPanel
# chmod 777 garante escrita mesmo quando o container roda como usuário não-root
RUN mkdir -p relatorios dados && chmod 777 relatorios dados

EXPOSE 3000
CMD ["node", "server.js"]
