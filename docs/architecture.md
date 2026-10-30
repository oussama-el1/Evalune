# Architecture

How Evalune is built and run: the technology, the containers, the repository layout and the backend
modules.

## Technology

| Layer | Technology |
| --- | --- |
| Frontend | React, Vite, TypeScript, Tailwind CSS, React Router (`apps/web`) |
| Backend | NestJS modular monolith, Prisma ORM 7, PostgreSQL (`apps/api`) |
| Real time | Socket.IO, with Redis for live state, jobs and timers |
| AI service | Python, FastAPI, open-source models running on our server (`apps/ai`) |
| Email | SMTP; Mailpit in development and evaluation |
| Authentication | Email and password; OAuth with Google and 42 |
| Tooling | pnpm workspaces (Node ≥ 22, see `.nvmrc`), Docker Compose |

We stay on Prisma ORM 7 (`^7` in `apps/api/package.json`): Prisma 6 only gets security fixes until
19 November 2026, and Prisma 8 is still a release candidate with a different API. `pnpm add prisma`
without a version now installs 8, so always add Prisma packages with `@^7`. Moving to 8 is a team
decision.

## Containers

The platform runs on our server as six Docker containers, started with `docker compose up --build`.
Browsers talk only to Nginx over HTTPS. Everything else stays inside the Docker network.

| Container | Technology | What it does |
| --- | --- | --- |
| `proxy` | Nginx | The only entry point. Handles HTTPS and rate limits, serves the built React app, and forwards `/api` and `/socket.io` to NestJS |
| `api` | NestJS, Socket.IO, Prisma | All business logic and the live exam |
| `db` | PostgreSQL 16 | All data |
| `cache` | Redis 7 | Job queue (auto-submit, AI jobs, emails), rate limits, live state of connected students |
| `ai` | Python, FastAPI | File reading (.docx, .csv), short-answer scoring, similarity check |
| `mail` | Mailpit | Catches emails so we can test them without a real mail server; replaced by a real SMTP service in production |

Uploaded files, database data, AI model files and certificates are kept in Docker volumes
(`uploads`, `pgdata`, `models`, `certs`). Configuration comes from `.env` (template: `.env.example`).

### How the containers communicate

| From | To | How | Used for |
| --- | --- | --- | --- |
| Browser | Nginx | HTTPS and WSS | Everything users do |
| Nginx | NestJS | HTTP and WebSocket | API and live events (Nginx serves the pages itself) |
| NestJS | PostgreSQL | Prisma | Reading and saving data |
| NestJS | Redis | Redis protocol | Jobs, timers, rate limits, live state |
| NestJS | Python AI | REST (results come back as jobs finish) | Import, AI suggestions, similarity |
| NestJS | Mail | SMTP | Invitation and notification emails |

The browser never calls the AI service, the database or Redis directly.

## Repository layout

| You build | Put it in |
| --- | --- |
| A page or feature UI | `apps/web/src/features/<feature>/` |
| Router, layouts, role guards (web) | `apps/web/src/app/` |
| A backend feature | `apps/api/src/modules/<module>/` |
| Cross-cutting backend code (guards, filters, pipes) | `apps/api/src/common/` |
| Tables | your section of `apps/api/prisma/schema.prisma` (see [database.md](database.md)) |
| Types, validation schemas, socket events shared by web and api | `packages/contracts/src/<domain>.ts` |
| A UI component used everywhere | `packages/ui/` |
| Shared TS / lint / format config | `packages/config/` |
| Test factories and API/socket test clients | `packages/test-utils/` |
| AI logic | `apps/ai/app/` |
| Docker and Nginx | `infra/` |
| Design prototype (read-only) | `reference/figma-make/` (see [design-handoff.md](design-handoff.md)) |

## Backend modules

One NestJS app split into modules. Each module owns its tables and routes.

| Module (`apps/api/src/modules/`) | Job | Owner |
| --- | --- | --- |
| `auth` | Sign up, log in, sessions, password hashing, OAuth | Member 1 |
| `users` | Profiles, avatars, contacts, online status | Member 1 |
| `organizations` | Organizations, members, Owner/Member roles | Member 1 |
| `invitations` | Exam links, email invitations, join flow, approvals | Member 1 |
| `notifications` | Save and push notifications | Member 1 |
| `files` | Upload, check, store, preview, delete | Member 1 |
| `questions` | Question bank, manual editor, tags, search | Member 2 |
| `exams` | Settings, pools, shuffle, publishing, statuses | Member 2 |
| `exam-sessions` | Lobby, live delivery, autosave, server timer, auto-submit, teacher actions, live monitor | Member 2 |
| `import` | Upload, send to the AI service, preview, save | Member 3 |
| `grading` | QCM correction, short-answer review, results publication | Member 3 |
| `analytics` | Statistics, PDF and CSV export | Member 3 |
| `ai-client` | Calls to the Python service, queue, time limits, retry | Member 3 |
| `access-control` | Role and ownership checks on every route and socket event; admin panel | Member 4 |
| `integrity` | Anti-cheating events, violation rules, integrity reports | Member 4 |
| `location` | Map area, school network and room code checks | Member 4 |

### Module boundaries

- A module never reads or writes another module's tables. It calls that module's exported service.
- Authorization uses Member 4's reusable guards and policies (platform role, organization membership,
  ownership, exam access, attempt ownership). Nobody re-implements authorization inside a controller.
  See [authorization-matrix.md](authorization-matrix.md).
- Notifications go through Member 1's internal `notify(userId, type, payload, targetUrl)` service,
  called in the same transaction that changes the related data.
- Admin controllers (Member 4) call the owning domain service (for example Member 1's organization
  service); they do not duplicate domain logic.

### Internal domain events and commands

| Event / command | Producer | Consumer | Purpose |
| --- | --- | --- | --- |
| `attempt.submitted` (event) | ExamSessions (Member 2) | Grading (Member 3) | Start QCM grading and queue short-answer suggestions |
| lock / unlock / submit attempt (commands) | Integrity (Member 4) | ExamSessions (Member 2) | Apply the outcome of a violation rule |
| Bulk save confirmed questions (service or `POST /organizations/{id}/questions/bulk`) | Import (Member 3) | Questions (Member 2) | Commit an import |
| Escalate similarity pair (service) | Grading (Member 3) | Integrity (Member 4) | Create an integrity review item |
| `notify(...)` (service) | All modules | Notifications (Member 1) | Toast + notification-center entry |

## API surfaces

| Surface | Contract | Notes |
| --- | --- | --- |
| Public HTTP API, `/api/v1` | [api/openapi.yaml](api/openapi.yaml) | Error codes in [authorization-matrix.md](authorization-matrix.md#response-codes) |
| Socket.IO, `/socket.io` | [api/socket-events.md](api/socket-events.md) | Event names and payload types live in `packages/contracts` |
| Internal AI service | [api/ai-service.md](api/ai-service.md) | Only the `api` container calls it (`AI_SERVICE_URL`) |

## Authentication and sessions

- Browser authentication uses a secure, HTTP-only session cookie. Tokens are never stored in `localStorage`.
- OAuth providers are `google` and `42`, using PKCE and `state`. Redirect URIs and client secrets are
  server configuration only. Never commit real OAuth credentials.
- Socket connections authenticate with the same session and are checked by the same guards.

## Implementation order

1. Members 1 and 2 design the data model and the Prisma conventions, and merge all tables, the first migration and a seed script in one pull request. Member 4 defines the guards, the audit format, the error format and the Docker infrastructure. Until this is merged, the other members build their pages on mock data shaped like `openapi.yaml`.
2. Member 1 implements sessions, users, organizations and files so every other module has identity and tenancy.
3. Member 2 implements questions, exams and attempt state transitions.
4. Members 1 and 2 finish invitations and the student join and start flow.
5. Member 4 adds location and integrity gates to the attempt lifecycle.
6. Member 3 implements import against Member 2's question contract.
7. Member 3 implements grading and results from Member 2's `attempt.submitted` event.
8. All members integrate notifications, audit events and real frontend API clients.
9. Analytics and exports come after the core exam lifecycle passes end-to-end tests.

## Running the project

There are two ways to run Evalune. Both use the same code and the same root `.env`.

| | Development (daily coding) | Production-style (check before merging, demo, evaluation) |
| --- | --- | --- |
| Command | `pnpm dev:infra`, then `pnpm dev:api` and `pnpm dev:web` | `docker compose up --build` |
| Open | <http://localhost:5173> | `https://localhost:<HTTPS_PORT>` (self-signed certificate warning is normal) |
| In Docker | `db`, `cache`, `ai`, `mail` | all six containers |
| On your machine | NestJS (`:3000`) and Vite (`:5173`), reload on save | nothing |
| API settings | `apps/api/.env` (`localhost` addresses) | root `.env` (Docker names: `db`, `cache`, `ai`, `mail`) |
| Mail inbox | <http://localhost:8025> (`MAILPIT_UI_PORT`) | same |

`docker-compose.dev.yml` only adds port mappings (bound to `127.0.0.1`) so programs on your machine
can reach Postgres `5432`, Redis `6379`, the AI service `8000` and Mailpit SMTP `1025`.

### First-time setup

```bash
corepack enable                              # once per machine: provides pnpm
pnpm install
cp .env.example .env                         # replace every CHANGE_ME
cp apps/api/.env.example apps/api/.env       # put the same Postgres password in DATABASE_URL
```

### Daily development

```bash
pnpm dev:infra          # start db, cache, ai, mail in Docker
pnpm dev:api            # terminal 1: NestJS on :3000, restarts on save
pnpm dev:web            # terminal 2: open http://localhost:5173 (forwards /api and /socket.io to :3000)
pnpm dev:infra:down     # stop the containers (data is kept)
```

- After pulling changes that add migrations, run `pnpm --filter @evalune/api prisma:deploy`.
- After changing `schema.prisma`, run `pnpm --filter @evalune/api prisma:migrate --name <change>` and
  commit the new folder in `apps/api/prisma/migrations/` (see [database.md](database.md)). The command
  also regenerates the Prisma client in `apps/api/src/generated/prisma`. That folder is not committed;
  `pnpm install` and `pnpm --filter @evalune/api prisma:generate` recreate it.

### Production-style check

```bash
pnpm dev:infra:down     # free the ports first if the dev containers are running
docker compose up --build
docker compose down     # stop; add -v only if you want to DELETE the database
```

The API container applies committed migrations on start (`prisma migrate deploy`).

Before opening a pull request, run from the repository root: `pnpm lint`, `pnpm typecheck`, `pnpm test`
and `pnpm build`.
