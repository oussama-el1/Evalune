# @evalune/contracts

Owner: all members (each owns the files of their domain; Member 4 reviews)

Types and validation schemas shared by `apps/web` and `apps/api`:
request/response bodies, socket event names and payloads, enums (roles, exam status, attempt status).

One file per domain in `src/` (`auth.ts`, `exams.ts`, `sessions.ts`, `integrity.ts`, ...), all re-exported from `src/index.ts`.
Change a contract in its own PR so both sides are updated together.
