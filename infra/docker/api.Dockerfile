FROM node:22-alpine AS build
RUN apk add --no-cache openssl && corepack enable
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile --filter @evalune/api... \
 && pnpm --filter @evalune/api prisma:generate \
 && pnpm --filter @evalune/api build \
 && pnpm deploy --filter @evalune/api --prod --legacy /app

FROM node:22-alpine
RUN apk add --no-cache openssl
WORKDIR /app
COPY --from=build /app .
COPY --from=build /repo/apps/api/dist ./dist
COPY --from=build /repo/apps/api/prisma ./prisma
EXPOSE 3000
CMD ["sh", "-c", "npx prisma db push --skip-generate && node dist/main.js"]
