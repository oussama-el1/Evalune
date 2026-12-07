*This project has been created as part of the 42 curriculum by oel-hadr, yslami, oafidi, ildaboun.*

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/evalune-logo-dark.svg">
    <img src="docs/images/readme/evalune-logo-light.svg" alt="Evalune" width="260">
  </picture>
</p>

<p align="center">
  <b>Import → publish → secure exam → AI-assisted grading</b><br>
  A 100% online exam platform for schools and training centers.
</p>

<p align="center">
  <a href="#description">Description</a> ·
  <a href="#instructions">Instructions</a> ·
  <a href="#resources">Resources</a> ·
  <a href="#team-information">Team</a> ·
  <a href="#project-management">Project management</a> ·
  <a href="#technical-stack">Stack</a> ·
  <a href="#database-schema">Database</a> ·
  <a href="#features-list">Features</a> ·
  <a href="#modules">Modules</a> ·
  <a href="#individual-contributions">Contributions</a>
</p>

<p align="center">
  React · NestJS · PostgreSQL · Prisma · Socket.IO · Redis · FastAPI · Docker
</p>

## Description

Evalune is a 100% online exam platform. A teacher imports an exam from a Word (.docx) or CSV file,
checks the questions, publishes the exam and invites students with a link. Students take it in the
browser under Secure Exam Mode (fullscreen, copy and paste blocked, tab switches detected, and for
on-site exams a location check). AI suggests scores for short answers; the teacher always makes the
final decision and publishes the results.

It is built for two kinds of organization: training companies that send remote level tests, and
schools that run on-site exams in an exam hall.

Main features:

- Accounts with email and password, Google and 42 sign-in, profiles, avatars and contacts with online status
- Organizations of teachers with an Owner, members and email invitations
- Question bank and exam builder, import from .docx and .csv with a preview to fix each question
- Exam invitations by email, by link, or with teacher approval
- Secure Exam Mode: lobby system check, location check (map area, school network or room code), live alerts to the teacher
- AI-assisted grading, results, statistics and exports
- An admin area for users, organizations, exams and integrity cases
- Real-time notifications for every change that concerns someone

The full picture is in [docs/project-overview.md](docs/project-overview.md).

## Instructions

### Requirements

- Node.js 22 or later
- Docker with Docker Compose
- pnpm 10, provided by `corepack enable`

### First-time setup

```bash
corepack enable                          # once per machine
pnpm install
cp .env.example .env                     # replace every CHANGE_ME
cp apps/api/.env.example apps/api/.env   # use the same Postgres password in DATABASE_URL
```

If ports 80 or 443 are already used on your machine, change `HTTP_PORT` and `HTTPS_PORT` in `.env`
(for example `8080` and `8443`).

### The first admin

Sign-up only creates teachers and students. Set the admin account in `.env` (and in `apps/api/.env`
for the development flow) before the first start:

```bash
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=a-long-password-of-15-or-more-characters
ADMIN_NAME=Platform Admin
```

When the API starts and no admin exists yet, it creates this account, already verified. Sign in with
it and open `/admin`. Once an admin exists these values are ignored: changing them later does not
reset the password. If the account was not created, the API log says why:
`docker compose logs api | grep FirstAdminService`.

### Two ways to run

| | Development flow | Production flow |
| --- | --- | --- |
| Use it for | Daily coding | Checking before a merge, the demo, the evaluation |
| Start | `pnpm dev:infra`, then `pnpm dev:api` and `pnpm dev:web` | `docker compose up --build` |
| Open | <http://localhost:5173> | `https://localhost:<HTTPS_PORT>` |
| In Docker | `db`, `cache`, `ai`, `mail` | All six services, including `proxy` and `api` |
| On your machine | API (`:3000`) and web app (`:5173`), reload on save | Nothing |
| Settings | `apps/api/.env` | `.env` |
| Stop | `Ctrl+C` in both terminals, then `pnpm dev:infra:down` | `docker compose down` |

#### Development flow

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

#### Production flow

```bash
pnpm dev:infra:down        # free the ports if the dev containers are running
docker compose up --build  # build and start all six services
docker compose down        # stop; add -v only to delete the database, uploads and AI models
```

The API applies committed migrations when it starts. The browser warns about the self-signed
certificate; that is expected.

Test emails land in Mailpit at `http://localhost:<MAILPIT_UI_PORT>` (8025 by default). `docker-compose.yml`
alone publishes only the proxy, so in the production-style flow add `-f docker-compose.dev.yml` to open the inbox.

### Before opening a pull request

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

## Resources

- Specifications written for this project: [docs/README.md](docs/README.md) (index and reading order)
- NestJS: <https://docs.nestjs.com>
- Prisma ORM 7: <https://www.prisma.io/docs>
- React: <https://react.dev>, React Router: <https://reactrouter.com>
- Tailwind CSS: <https://tailwindcss.com/docs>
- Socket.IO: <https://socket.io/docs/v4>
- FastAPI: <https://fastapi.tiangolo.com>
- PostgreSQL: <https://www.postgresql.org/docs>
- Redis: <https://redis.io/docs>
- OWASP Cheat Sheet Series (sessions, CSRF, file upload): <https://cheatsheetseries.owasp.org>

### How we used AI

We used AI (Claude Code) as a tool, mainly for two jobs:

- **Writing tests:** the AI drafted test scripts that call the real API and pages: the success
  case, invalid input, `401` and `403`, and attempts to reach another user's data.
- **Reviewing pull requests:** before a merge, the AI read the change against our specification
  in `docs/` and listed possible bugs, missing permission checks and gaps in the contract.

A member always checked the result. The owner of the feature read every suggestion, ran the tests
and decided what to keep; nothing was merged on the AI's word alone. Any AI assistant had to follow
the same rules as us: read the specification first, work on one user story at a time, stay inside
the owner's area, and stop and ask when the docs do not answer.

## Team Information

| Member | Login | Team role | Owns |
| --- | --- | --- | --- |
| Member 1 | oel-hadr | Product Owner + developer: keeps the backlog, sets priorities, accepts finished features | Accounts, organizations, invitations, notifications, files |
| Member 2 | yslami | Project Manager / Scrum Master + developer: runs meetings, keeps the board and deadlines | Exam builder, publishing, live exam, live monitor, search |
| Member 3 | oafidi | AI/ML Lead + developer: chooses and tests the AI models, owns the Python service | File import, AI correction, results, statistics, exports |
| Member 4 | ildaboun | Tech Lead + developer: sets up the project, decides technical rules, reviews risky PRs | Infrastructure, permissions, anti-cheating, location check |

Details: [docs/ownership.md](docs/ownership.md).

## Project Management

- **Board:** a GitHub Project with one card per user story, each card a GitHub issue assigned to
  its owner (<https://github.com/users/oussama-el1/projects/1>).
- **Work split:** each member owns complete features, from the database table to the page, so
  nobody waits for someone else's half of a feature ([docs/ownership.md](docs/ownership.md)).
- **Flow:** one user story = one branch = one pull request into `main`, reviewed before merging;
  nobody pushes to `main` directly ([docs/evalune-development-workflow.md](docs/evalune-development-workflow.md)).
- **Specification first:** the API contract ([docs/api/openapi.yaml](docs/api/openapi.yaml)), the
  socket events, the database and the permissions are written in `docs/` before the code. Every
  decision is logged with its reason in [docs/decisions.md](docs/decisions.md).
- **Communication:** Discord for daily talk, quick questions and meetings; GitHub issues and the
  Project board for who does what and the state of every story; pull request comments for code
  discussions.

**GitHub Issues.** Every user story is a GitHub issue, **assigned to the member who owns it** and
labelled `story` and `member-1` to `member-4`. Questions the team has to settle together get the
`decision` label, and changes to an API contract get a `[Contract]` issue that the members concerned
discuss in the comments. A pull request links its issue, so the card moves to Done when the PR is
merged and accepted.

<p align="center">
  <img src="docs/images/readme/github-issues.png" alt="The repository's GitHub issues: one issue per user story with member and story labels and the assignee's avatar, plus decision and contract issues" width="900">
</p>
<p align="center"><sub>Issues: one per story, assigned to its owner.</sub></p>

**GitHub Project board.** The issues are the cards of the board. Each card shows its issue
number, its assignee, its linked pull request, and progress when it has sub-issues. The columns
follow the life of a story:

| Column | Meaning |
| --- | --- |
| Todo | Not started |
| In progress | Someone is building it |
| In review | PR open, waiting for review |
| Done | Merged and accepted by the Product Owner |

<p align="center">
  <img src="docs/images/readme/project-board.png" alt="The Evalune GitHub Project board with the No Status, Todo, In progress, In review and Done columns, one card per user story" width="900">
</p>
<p align="center"><sub>The Evalune board.</sub></p>

## Technical Stack

| Layer | Technology | Why |
| --- | --- | --- |
| Frontend | React, Vite, TypeScript, Tailwind CSS, React Router | One typed language with the backend; fast reloads; the design system maps to Tailwind tokens |
| Backend | NestJS (modular monolith), TypeScript | One module per owner with clear boundaries; guards, pipes and DTO validation built in |
| Database | PostgreSQL with Prisma ORM 7 | Relational data (organizations, exams, attempts, grades) with constraints; typed queries and versioned migrations |
| Real time | Socket.IO with Redis | Notifications, online status and live exam state; Redis holds sessions, presence, queues and rate limits |
| AI service | Python, FastAPI, OpenAI models through their API | Our server cannot run a language model fast enough; only answer texts are sent, never names (decision G7) |
| Proxy | Nginx | HTTPS, one entry point for the web app, the API and the sockets, rate limiting |
| Email | SMTP, Mailpit locally | Verification, password reset and invitation emails, testable without a real mailbox |
| Tooling | pnpm workspaces, Docker Compose | Shared types in `packages/contracts`; the whole project starts with one command |

Details: [docs/architecture.md](docs/architecture.md).

## Database Schema

PostgreSQL, 32 tables managed by Prisma migrations (`apps/api/prisma/schema.prisma`). Each module
reads and writes only its own tables and calls another module's service for the rest.

| Area | Main tables |
| --- | --- |
| Accounts, organizations, invitations, notifications, files | `User`, `AuthToken`, `OAuthIdentity`, `Organization`, `Membership`, `OrganizationInvitation`, `Contact`, `ExamJoinLink`, `ExamInvitation`, `Notification`, `File` |
| Questions, exams, attempts, answers | `Question`, `Exam`, `ExamQuestion`, `Attempt`, `AttemptQuestion`, `Answer` |
| Grading, results, exports | `AnswerGrade`, `AttemptResult`, `SimilarityPair`, `ExportJob` |
| Integrity, location, audit | `IntegrityPolicy`, `IntegrityEvent`, `IntegrityDecision`, `IntegrityCase`, `SystemCheck`, `LocationRule`, `LocationCheck`, `AuditEvent` |

Sessions, online status, live attempt state, job queues and rate limits live in Redis. Every field,
relation and lifecycle, with diagrams: [docs/database.md](docs/database.md).

## Features List

| Feature | Member |
| --- | --- |
| Sign-up, sign-in, email verification, password reset, Google and 42 sign-in, sessions | Member 1 |
| Profile, avatar, contacts with online status | Member 1 |
| Organizations: create, edit, delete, invite teachers, roles, ownership transfer | Member 1 |
| Exam invitations: email, CSV, contacts, open link, approval | Member 1 |
| Notifications (bell, page, real time) and file storage | Member 1 |
| Legal and help pages | Member 1 |
| Question bank, question editor, exam builder, exam settings, publishing | Member 2 |
| Live exam, autosave, live monitor | Member 2 |
| Search, filters and sorting | Member 2 |
| Import from .docx and .csv with preview | Member 3 |
| AI grading suggestions, teacher review, results, statistics, exports | Member 3 |
| Admin area: users, organizations, exams, audit log, integrity cases | Member 4 |
| Secure Exam Mode: lobby system check, integrity policy, violation rules, live alerts, integrity report | Member 4 |
| Location check: map area, school network, rotating room code | Member 4 |
| Infrastructure: Docker Compose, Nginx, HTTPS, rate limits | Member 4 |

Every story with its acceptance criteria: [docs/user-stories.md](docs/user-stories.md); behaviour:
[docs/features.md](docs/features.md).

## Modules

We need 14 points. We aim for 14 core points plus bonus modules.

| Category | Module | Type | Points | Lead | What it covers in Evalune |
| --- | --- | --- | --- | --- | --- |
| Web | Framework for frontend and backend | Major | 2 | Member 4 | React and NestJS |
| Web | Real-time features (WebSockets) | Major | 2 | Member 2 | Live exam, autosave, live monitor, reconnect; live notifications and online status |
| User Management | Standard user management | Major | 2 | Member 1 | Profile, avatar with default, profile page, contacts with online status |
| User Management | Advanced permissions | Major | 2 | Member 4 | Admin views, edits and deletes users and roles; different pages per role |
| User Management | Organization system | Major | 2 | Member 1 | Create, edit, delete organizations; add and remove members; act inside the organization |
| Modules of choice | Secure Exam Mode with location check (custom) | Major | 2 | Member 4 | Anti-cheating protections, location check, live alerts, integrity report |
| Web | ORM | Minor | 1 | Members 1 and 2 | Prisma schema and migrations |
| Web | Notification system | Minor | 1 | Member 1 | A notification for every create, update and delete that concerns someone |
| AI | LLM system interface (bonus) | Major | 2 | Member 3 | Suggests short-answer scores, streams the reason, rate limit per user |
| AI | RAG system (bonus) | Major | 2 | Member 3 | Teacher help assistant that answers only from the retrieved help passages |
| Data and Analytics | Advanced analytics dashboard (bonus) | Major | 2 | Member 3 | Charts, live updates, PDF and CSV export, filters |
| Data and Analytics | Data export and import (bonus) | Minor | 1 | Member 3 | Import .csv and .docx with validation and bulk save; export results as PDF and CSV |
| Web | File upload and management (bonus) | Minor | 1 | Member 1 | Images (PNG, JPEG, WebP), .docx and .csv; checks on both sides; preview; progress; delete |
| Web | Advanced search (bonus) | Minor | 1 | Member 2 | Filters, sorting and pages on exams and questions |

Core: 14 points. Bonus: 9 planned, at most 5 counted.

### Custom module: Secure Exam Mode with location check (Major)

- **Why we chose it:** without anti-cheating and location control, online exam results cannot be
  trusted. It is the core value of the product.
- **Technical challenges:** browser APIs (Fullscreen, Page Visibility, Geolocation, screen
  detection), distance and accuracy checks on the server, a rotating room code, live event streams per
  student, violation rules, and reconnection without losing state.
- **Value:** remote exams stay fair, and on-site exams can only be taken in the hall.
- **Why it is a Major:** it touches the frontend, the backend, the database, WebSockets and the AI
  similarity check, and it is as large as the Major modules in the subject.

## Individual Contributions

### Member 1 (oel-hadr): Product Owner + developer

Kept the backlog and the specification in `docs/`, and accepted finished features.

- **Data model:** the first full Prisma schema for the whole app, with Member 2.
- **Accounts:** sign-up, email verification, password reset, sign-in and sessions kept in Redis
  behind an HTTP-only cookie; Google and 42 sign-in.
- **Profile:** name, avatar upload and a default avatar; contacts with requests and live online status.
- **Organizations:** create, edit and delete; invite teachers by email; change roles; transfer
  ownership; an organization switcher in the teacher sidebar.
- **Exam invitations:** by email, from a CSV file, from contacts, or with an open link that can
  require approval; the join page.
- **Notifications and files:** live notifications in the bell and on their own page, branded
  emails, file uploads served through short-lived signed links.
- **Public pages and setup:** welcome, legal, help and error pages; most of the Docker Compose
  and Nginx setup; the shared UI component package.

Challenges:

- **Sign-in with Google or 42 for an email that already has an account.** We ask for the
  account's password once before linking, so nobody can take over an account through a provider.
- **Online status with several tabs open.** Each user has a set of open sockets in Redis, and a
  person is online while that set is not empty. The sets are cleared when the API starts, so nobody
  stays online after a restart.
- **Notifications for changes that were rolled back.** A notification is saved in the same
  database transaction as the change and only sent after it is committed.

### Member 2 (yslami): Project Manager / Scrum Master + developer

Ran the meetings, kept the board and the deadlines, and removed blockers.

- **Questions:** writing and editing questions by hand, the question bank, and editing a bank
  question in a side drawer.
- **Exams:** the exam builder with saved drafts and a draft review, the exam settings pages, and
  the teacher exams index.
- **Import support:** services that create many questions and add them to an exam in one
  transaction, used by the import (with Member 3).
- **Search:** filters and sorting on exams and questions (in progress).

Challenges:

- **A teacher edits a question after the exam is published.** The exam keeps a frozen copy of
  each question, so students always see what was published.
- **An import fails halfway.** Questions from an import are saved in one transaction: either all
  of them are created, or none.

### Member 3 (oafidi): AI/ML Lead + developer

Chose and tested the AI models, and owns the Python service.

- **AI service (Python, FastAPI):** short-answer scoring suggestions, detection of answers that
  are too similar between students, and a help assistant that answers questions about the platform.
- **Import:** the upload step with downloadable .csv and .docx templates, and the import workflow.
- **Grading:** the grading overview, review of choice questions, review of short answers with
  the AI suggestions, and the similar-answers page.
- **Results and analytics:** publishing results, the results index, statistics pages and exports.

Challenges:

- **Exam answers are private.** Only the answer text goes to the AI provider, never a name or an
  email, and the provider is asked not to store it.
- **The AI must not decide alone.** The AI only suggests a score with its reason; the teacher
  confirms or changes every score.

### Member 4 (ildaboun): Tech Lead + developer

Set the technical rules and reviewed risky pull requests (sockets, authentication, Docker).

- **Permissions:** the shared guards that check who owns an exam, who is invited to it, and who
  has which role in an organization.
- **Admin area:** list, view, edit, suspend, restore and delete users, and change their role.
- **Secure Exam Mode:** the exam's integrity policy (security level, violation rule and threshold)
  and the student lobby system check (browser, fullscreen, screens).
- **Location check:** the teacher's rules (map area, school network, rotating room code shown on a
  projector page) and the student's check and rechecks.

Challenges:

- **Checking location without tracking students.** The server keeps only the result and the
  distance, never the coordinates.
- **A room code nobody can guess or reuse.** The code changes over time and comes from a secret
  that never leaves the server.
- **Too many rechecks.** Location rechecks are limited, with a clear error when the limit is hit.
