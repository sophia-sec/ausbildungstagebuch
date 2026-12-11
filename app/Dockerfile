FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# "npm ci" installiert exakt die Versionen aus package-lock.json (reproduzierbar,
# keine ueberraschenden Updates beim Bauen).
RUN npm ci --no-audit --no-fund

FROM node:20-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN apk add --no-cache tzdata && addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
RUN mkdir -p /app/data/signed && chown -R nextjs:nodejs /app/data
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
# Next.js' Standalone-Output-Tracing erkennt pdfkit's Font-Dateien (werden
# zur Laufzeit ueber einen dynamisch berechneten Pfad geladen, nicht per
# normalem import/require) nicht zuverlaessig und laesst sie beim Kopieren
# manchmal aus. Deshalb hier das komplette pdfkit-Paket (inkl. Font-Dateien)
# explizit nachkopieren, damit @react-pdf/renderer zur Laufzeit funktioniert.
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/pdfkit ./node_modules/pdfkit
USER nextjs
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
CMD ["node", "server.js"]
