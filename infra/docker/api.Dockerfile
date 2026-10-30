FROM node:22-alpine AS build
RUN apk add --no-cache openssl && corepack enable
WORKDIR /repo
COPY . .
# Install, compile, then copy only the API and its production dependencies to /app.
RUN pnpm install --frozen-lockfile --filter @evalune/api... \
 && pnpm --filter @evalune/api prisma:generate \
 && pnpm --filter @evalune/api build \
 && pnpm deploy --filter @evalune/api --prod --legacy /app

FROM node:22-alpine
RUN apk add --no-cache openssl
WORKDIR /app
COPY --from=build /app .
EXPOSE 3000
# Apply committed migrations (apps/api/prisma/migrations), then start the API.
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && node dist/main.js"]
