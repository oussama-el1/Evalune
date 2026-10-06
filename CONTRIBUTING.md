# Contributing to Evalune

## Branches

- `main` is always deployable. Nobody pushes to it directly.
- One branch per task: `feat/<member>-<short-name>`, `fix/<short-name>`, `chore/<short-name>`.
  Example: `feat/m2-autosave`.

## Commits

Format: `type(scope): what changed`

- types: `feat`, `fix`, `refactor`, `docs`, `test`, `chore`
- scope: the module or folder, for example `exams`, `auth`, `infra`, `frontend`

Example: `feat(exam-sessions): save answers over WebSocket`

## Pull requests

- One task = one PR. Keep it small enough to review in 15 minutes.
- At least one review from another member. Member 4 reviews anything touching
  the Prisma schema, sockets, auth or Docker.
- Fill in the PR template. Merge only when CI is green.

## Code rules

- Each member works in their own backend modules and their own pages (see the spec, section 7).
- Never read another module's tables directly; call its exported service.
- Every route: DTO validation + role/ownership guard.
- Socket event names and payloads live in `packages/contracts`. Do not invent new ones without telling the team.
- No secrets in code. Add new settings to `.env.example`.

## Where your code goes

| You build | Put it in |
| --- | --- |
| A page or feature UI | `apps/web/src/features/<feature>/` |
| A backend feature | `apps/api/src/modules/<module>/` |
| Tables | your section of `apps/api/prisma/schema.prisma` |
| Types shared by web and api | `packages/contracts/src/<domain>.ts` |
| A component used everywhere | `packages/ui/` |
| AI logic | `apps/ai/app/` |

`reference/figma-make/` is the design prototype. Read it, copy from it, never edit it.

## Getting started

```bash
corepack enable          # gives you pnpm
pnpm install
git checkout -b feat/m2-question-editor
```
