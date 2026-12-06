# Builds apps/web, then serves it with Nginx (HTTPS).
FROM node:22-alpine AS web
RUN corepack enable
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile --filter @evalune/web... && pnpm --filter @evalune/web build

FROM nginx:1.27-alpine
RUN apk add --no-cache openssl
COPY infra/nginx/nginx.conf /etc/nginx/nginx.conf
COPY infra/nginx/entrypoint.sh /entrypoint.sh
COPY --from=web /repo/apps/web/dist /usr/share/nginx/html
RUN chmod +x /entrypoint.sh
EXPOSE 80 443
ENTRYPOINT ["/entrypoint.sh"]
