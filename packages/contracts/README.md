# @evalune/contracts

Owner: all members (each owns the files of their domain; Member 4 reviews)

Types and validation schemas shared by `apps/web` and `apps/api`:
request/response bodies, socket event names and payloads, enums (roles, exam status, attempt status).

One file per domain in `src/` (`auth.ts`, `exams.ts`, `sessions.ts`, `integrity.ts`, ...), all re-exported from `src/index.ts`.
Change a contract in its own PR so both sides are updated together.

The package is compiled to CommonJS in `dist/`, with matching TypeScript declarations. Root API and
web development commands build it before starting, and both production builds do the same. If a
contract changes while a development server is running, stop and rerun `pnpm dev:api` or
`pnpm dev:web` so the package is rebuilt and the consumer reloads it.
