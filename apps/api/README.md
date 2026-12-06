# apps/api: NestJS modular monolith

All routes under `/api/v1`, live events over Socket.IO at `/socket.io`.

| Owner | Modules (`src/modules/`) |
| --- | --- |
| Member 1 | `auth`, `users`, `organizations`, `invitations`, `notifications`, `files` |
| Member 2 | `questions`, `exams`, `exam-sessions` |
| Member 3 | `import`, `grading`, `analytics`, `ai-client` |
| Member 4 | `access-control`, `integrity`, `location` |

Rules: a module never reads another module's tables; it calls that module's exported service.
Request/response shapes come from `@evalune/contracts`.
