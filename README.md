# Evalune

A 100% online exam platform: import an exam, publish it, run it under Secure Exam Mode, and grade it
with AI help. This pnpm monorepo holds `apps/web` (React), `apps/api` (NestJS), `apps/ai` (FastAPI)
and the shared code in `packages/`.

## Requirements

- Node.js 22 or later
- Docker with Docker Compose
- pnpm 10, provided by `corepack enable`

## First-time setup

```bash
corepack enable                          # once per machine
pnpm install
cp .env.example .env                     # replace every CHANGE_ME
cp apps/api/.env.example apps/api/.env   # use the same Postgres password in DATABASE_URL
```

If ports 80 or 443 are already used on your machine, change `HTTP_PORT` and `HTTPS_PORT` in `.env`
(for example `8080` and `8443`).

## Two ways to run

| | Development flow | Production flow |
| --- | --- | --- |
| Use it for | Daily coding | Checking before a merge, the demo, the evaluation |
| Start | `pnpm dev:infra`, then `pnpm dev:api` and `pnpm dev:web` | `docker compose up --build` |
| Open | <http://localhost:5173> | `https://localhost:<HTTPS_PORT>` |
| In Docker | `db`, `cache`, `ai`, `mail` | All six services, including `proxy` and `api` |
| On your machine | API (`:3000`) and web app (`:5173`), reload on save | Nothing |
| Settings | `apps/api/.env` | `.env` |
| Stop | `Ctrl+C` in both terminals, then `pnpm dev:infra:down` | `docker compose down` |

### Development flow

```bash
pnpm dev:infra          # start Postgres, Redis, the AI service and Mailpit in Docker
pnpm dev:api            # terminal 1: NestJS API on :3000, restarts on save
pnpm dev:web            # terminal 2: http://localhost:5173, forwards /api and /socket.io to the API
pnpm dev:infra:down     # stop the containers; the data is kept
```

Database commands:

```bash
pnpm --filter @evalune/api prisma:deploy                    # after pulling new migrations
pnpm --filter @evalune/api prisma:migrate --name <change>   # after editing schema.prisma
```

### Production flow

```bash
pnpm dev:infra:down        # free the ports if the dev containers are running
docker compose up --build  # build and start all six services
docker compose down        # stop; add -v only to delete the database, uploads and AI models
```

The API applies committed migrations when it starts. The browser warns about the self-signed
certificate; that is expected.

In both flows, test emails land in Mailpit at `http://localhost:<MAILPIT_UI_PORT>` (8025 by default).

## Before opening a pull request

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

## Documentation

Start with [docs/README.md](docs/README.md). It lists the documents in the order to read them.
