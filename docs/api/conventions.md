# API conventions

Rules every route in [openapi.yaml](openapi.yaml) follows. Frontend page URLs (for example
`/teacher/exams/:id/monitor`) and backend API URLs are different things: pages are listed in
[../design-handoff.md](../design-handoff.md#screen-inventory), API routes here.

## HTTP

- Public prefix: `/api/v1`. Nginx forwards `/api` and `/socket.io` to NestJS.
- Browser authentication: secure, HTTP-only session cookie. Never store access tokens in `localStorage`.
- IDs: UUIDs. Human invitation codes and room codes are short strings.
- Dates: ISO 8601 UTC strings.
- Pagination: `?page=1&pageSize=25`; responses return `{ data, meta: { page, pageSize, total, pageCount } }`
  (`components.schemas.PageMeta`, `components.parameters.Page` / `PageSize`).
- Filtering and sorting: query parameters, for example `?status=published&search=biology&sort=-createdAt`.
- Downloads return a file or a short-lived signed URL. Never expose storage paths.
- Commands that may be retried accept an `Idempotency-Key` header (`components.parameters.IdempotencyKey`).
  Already marked: autosave, submit, force-submit, bulk invitations, publish exam, commit / retry import,
  publish results, create export. The route owner adds it to any other retryable command.

## Errors

| Status | When | Body |
| --- | --- | --- |
| `401` | No session | `{ code, message }` |
| `403` | Signed in, but role or ownership check fails | `{ code, message }` |
| `404` | Resource not found | `{ code, message }` |
| `409` | Conflict or invalid state transition (publish an invalid exam, submit twice…) | `{ code, message }` |
| `422` | DTO validation failed | `{ code, message, fieldErrors }` |

`code` is a stable machine-readable string (for example `EXAM_NOT_PUBLISHABLE`); `message` is for
humans. The error filter lives in `apps/api/src/common/` (Member 4).

## Side effects

- Every write creates an audit entry.
- Every create, update or delete that concerns another user calls Member 1's `notify(...)` service
  in the same transaction (US-41).
- Multi-record changes run in one Prisma transaction.

## Changing the contract

`openapi.yaml` was generated from the original route inventory and is now **maintained by hand**.

1. Change `openapi.yaml` in the same PR as the controller. A route that is not in the file does not exist.
2. When you implement a slice, replace the `PendingSchema` response with real request / response
   schemas that match your DTOs and the types in `packages/contracts`.
3. Keep `x-owner`, `x-module` and `x-user-stories` correct on each operation.
4. Adding, removing or renaming a route needs the API owner's review, and Member 4's if it touches auth.
5. Lint before pushing: `npx @redocly/cli lint docs/api/openapi.yaml`.

## Definition of done for every API route

- DTO validation and OpenAPI documentation.
- Authentication and the correct role / ownership guard ([../authorization-matrix.md](../authorization-matrix.md)).
- Service-level business rule and valid state transition.
- Prisma transaction where multiple records change.
- Audit entry for every write.
- Notification / domain event when another user is affected.
- Tests: success, validation (`422`), authorization (`401` / `403`), and failure (`404` / `409`).
- Frontend loading, empty, success and failure states wired to the real response.
- No secrets, storage paths, hidden scores or answer keys leaked.
