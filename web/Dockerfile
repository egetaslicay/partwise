FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS build
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# One-shot job: apply SQL migrations (and optionally seed demo data).
FROM deps AS migrate
COPY drizzle ./drizzle
COPY scripts ./scripts
COPY src/db ./src/db
COPY tsconfig.json ./
CMD ["npx", "tsx", "scripts/migrate.ts"]

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
USER node
EXPOSE 3000
CMD ["node", "server.js"]
