# ---------- dépendances ----------
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ---------- build ----------
FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# ---------- exécution ----------
FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
# Application Next.js autonome
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
# Scripts (migrations, seed, rappels) et leurs dépendances
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/src ./src
COPY --from=build /app/tsconfig.json ./tsconfig.json
USER app
EXPOSE 3000
# Applique les migrations puis démarre le serveur
CMD ["sh", "-c", "npx tsx scripts/migrate.ts && node server.js"]
