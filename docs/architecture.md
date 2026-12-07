# Architecture

How Evalune is built and run: the technology, the containers, the repository layout and the backend
modules.

## Technology

| Layer | Technology |
| --- | --- |
| Frontend | React, Vite, TypeScript, Tailwind CSS, React Router (`apps/web`) |
| Backend | NestJS modular monolith, Prisma ORM 7, PostgreSQL (`apps/api`) |
| Real time | Socket.IO, with Redis for live state, jobs and timers |
| AI service | Python, FastAPI, OpenAI models through their API (`apps/ai`, decision G7) |
| Email | SMTP; Mailpit in development and evaluation; a real service (for example Gmail) through `SMTP_USER` and `SMTP_PASSWORD` (N7) |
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
| `proxy` | Nginx | The only entry point. Handles HTTPS and rate limits (20 requests a second per IP, bursts of 40, then `429 TOO_MANY_REQUESTS`), serves the built React app, and forwards `/api` and `/socket.io` to NestJS |
| `api` | NestJS, Socket.IO, Prisma | All business logic and the live exam |
| `db` | PostgreSQL 16 | All data |
| `cache` | Redis 7 | Job queue (auto-submit, AI jobs, emails), rate limits, live state of connected students |
| `ai` | Python, FastAPI, OpenAI API | Short-answer scoring, similarity check, help answers (RAG) |
| `mail` | Mailpit | Catches emails so we can test them without a real mail server; replaced by a real SMTP service in production |

Uploaded files, database data and certificates are kept in Docker volumes
(`uploads`, `pgdata`, `certs`). Configuration comes from `.env` (template: `.env.example`).

### How the containers communicate

| From | To | How | Used for |
| --- | --- | --- | --- |
| Browser | Nginx | HTTPS and WSS | Everything users do |
| Nginx | NestJS | HTTP and WebSocket | API and live events (Nginx serves the pages itself) |
| NestJS | PostgreSQL | Prisma | Reading and saving data |
| NestJS | Redis | Redis protocol | Jobs, timers, rate limits, live state |
| NestJS | Python AI | REST (results come back as jobs finish) | AI suggestions, similarity |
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

## Backend modules

One NestJS app split into modules. Each module owns its tables and routes.

| Module (`apps/api/src/modules/`) | Job | Owner |
| --- | --- | --- |
| `auth` | Sign up, log in, sessions, password hashing, OAuth | Member 1 |
| `users` | Profiles, avatars, contacts, online status. Contacts and presence are a child module, `ContactsModule` in `users/contacts/` (M7) | Member 1 |
| `organizations` | Organizations, members, Owner/Member roles | Member 1 |
| `invitations` | Exam links, email invitations, join flow, approvals | Member 1 |
| `notifications` | Save and push notifications | Member 1 |
| `files` | Upload, check, store, preview, delete | Member 1 |
| `questions` | Question bank, manual editor, tags, search | Member 2 |
| `exams` | Settings, pools, shuffle, publishing, statuses | Member 2 |
| `exam-sessions` | Lobby, live delivery, autosave, server timer, auto-submit, teacher actions, live monitor | Member 2 |
| `import` | Save the questions the browser read and the teacher previewed | Member 3 |
| `grading` | QCM correction, short-answer review, results publication | Member 3 |
| `analytics` | Statistics, PDF and CSV export | Member 3 |
| `ai-client` | Calls to the Python service, queue, time limits, retry | Member 3 |
| `access-control` | Role and ownership checks on every route and socket event; admin panel | Member 4 |
| `integrity` | Anti-cheating events, violation rules, integrity reports | Member 4 |
| `location` | Map area, school network and room code checks | Member 4 |

### Module boundaries

- A module never reads or writes another module's tables. It calls that module's exported service
  (listed in [Module interfaces](#module-interfaces)) or reacts to its domain events.
- Authorization uses Member 4's reusable guards and policies (platform role, organization membership,
  ownership, exam access, attempt ownership). Nobody re-implements authorization inside a controller.
  See [authorization-matrix.md](authorization-matrix.md).
- Notifications go through Member 1's `notify(tx, ...)`, called inside the same transaction that
  changes the related data; it returns `send()`, and the caller runs it after the commit for the
  live push ([decisions.md](decisions.md) N3, N4).
- Admin controllers (Member 4) call the owning domain service (for example Member 1's organization
  service); they do not duplicate domain logic.

## Module interfaces

This is the contract between members. Each module exports one service (its `*.module.ts` lists it in
`exports`), and other modules call only the methods below. With this list, every member can build
against the others before they are finished.

How to use it:

- **Stub first.** Within a day of the schema being merged, each owner pushes their service with these
  method signatures, and stub bodies where the logic is not written yet (fixed fake data, or
  `NotImplementedException`). Others code against the signatures and get the real behaviour when it
  lands. Changing a signature means telling its callers.
- **Transactions.** Methods that write accept an optional Prisma transaction client `tx` as the
  first argument, so a caller can combine its own write, the audit entry and the notification in one
  transaction.
- **Return plain objects**, not Prisma models with relations, so callers never depend on another
  module's tables.
- **Errors.** Methods throw Nest HTTP exceptions with the codes from the
  [authorization matrix](authorization-matrix.md#response-codes) (`404`, `409`), so a controller can
  let them pass through.
- Method names are the plan. The owner may rename a method while building it, as long as this page
  and the callers are updated in the same pull request.

### Member 1 modules

**`auth`**: `SessionService`

| Method | Returns | Called by | For |
| --- | --- | --- | --- |
| `listActive({ userId? })` | Session summaries (id, user, created, last seen, IP) | access-control | `GET /admin/sessions` |
| `revoke(sessionId)` | nothing | access-control | `POST /admin/sessions/{id}/revoke` |
| `revokeAllForUser(userId)` | number revoked | users (suspend, anonymize) | A1, A7 |

`auth` also exports the `@CurrentUser()` decorator and the `SessionUser` type (`{ userId }`) that
Member 4's guards read. Inside `auth`, `SessionService.start(req, userId, { rememberMe })` and
`end(req, res)` sign in and out; `AuthTokenService` issues and consumes email-verification and
password-reset tokens.

**`users`**: `UsersService`

| Method | Returns | Called by | For |
| --- | --- | --- | --- |
| `getAccessProfile(userId)` | `{ role, status, emailVerified, onboarded, deleted }` | access-control (every request) | A2 |
| `create({ email, name, passwordHash })` · `findForLogin(email)` · `setPasswordHash(...)` · `replacePendingRegistration(...)` · `markEmailVerified(userId)` · `getCurrentUser(userId)` | `CurrentUser` / login data | auth | Sign-up, sign-in, verification, password reset; `findForLogin` is the only method that reads the password hash |
| `hasActiveAdmin()` · `createFirstAdmin({ email, name, passwordHash })` | `boolean` / `'created' \| 'admin_exists' \| 'email_taken'` | auth (`FirstAdminService`, on start) | A52; never promotes an existing account |
| `completeOnboarding(userId, { role, name? })` | `CurrentUser`, or `409 ALREADY_ONBOARDED` | auth, invitations (sign-up from an invitation) | A21 |
| `onboardAsTeacher(tx, userId)` | nothing; no change if the role was already chosen | organizations (accepting a teacher invitation, O9) | A21 |
| `onboardAsStudent(tx, userId)` | nothing; no change if the role was already chosen | invitations (joining an exam, I13) | A21 |
| `getSummaries(userIds[], tx?)` | `{ id, name, email, avatarUrl }[]` | every module that shows people | Names in lists, monitor, grading, audit; `tx` joins the caller's transaction (exams index) |
| `findByEmail(email)` | summary or `null` | invitations, organizations | Match invitations to accounts |
| `findIdsByName(search)` | `string[]` of matching user IDs | access-control (`GET /admin/exams`) | Find exam owners by case-insensitive name search |
| `setRole(tx, userId, role, actorId)` | summary | access-control | US-11 |
| `suspend(tx, userId, reason, actorId)` / `restore(...)` | summary | access-control | US-11; revokes sessions |
| `anonymize(tx, userId, actorId)` | nothing | access-control | A7 |
| `adminSearch(filters, page)` | page of users | access-control | `GET /admin/users` |
| `listCreatedBetween({ from, until })` | `{ created: { createdAt, role }[], before }`, deleted accounts left out | analytics (`GET /admin/statistics`), access-control (admin dashboard) | Account growth series |

**`organizations`**: `OrganizationsService`

| Method | Returns | Called by | For |
| --- | --- | --- | --- |
| `getMembership(organizationId, userId)` | `{ role }` or `null` | access-control (org guard) | Organization access |
| `listForUser(userId)` | `{ id, name, role }[]` | auth (`GET /auth/session`), grading (index) | Session payload; the grading index lists only exams in these organizations |
| `isActive(organizationId)` | boolean | access-control (org guard; exams gets it through the guard, M6) | Suspended or deleted organizations are read-only |
| `getNames(organizationIds[])` | `Map<id, name>`, deleted organizations included | exam-sessions (`GET /students/me/exams`), access-control (`GET /admin/sessions`) | Display organization names in the student exam list and admin active sessions |
| `adminList(filters, page)` / `adminGet(id)` | organizations with member counts | access-control | `/admin/organizations` |
| `suspend(tx, id, reason, actorId)` / `restore(...)` | summary | access-control | Admin suspension |
| `deleteByAdmin(id)` | `{ id, name, deletedAt }` | access-control (admin delete) | The same soft delete as the Owner's (O3), also when suspended; every member is notified |
| `listCreatedBetween({ from, until })` | `{ created: Date[], before }`, deleted organizations left out | analytics (`GET /admin/statistics`) | Organization growth series |
| `requireExisting(id)` / `requireWritable(id)` | `{ id, name, status }` / `{ id, name }` | organizations | `404` when missing or deleted; `requireWritable` also `409` when suspended |

**`invitations`**: `InvitationsService`

| Method | Returns | Called by | For |
| --- | --- | --- | --- |
| `canStart(examId, userId)` | `{ allowed, reason? }` (joined or approved, not revoked) | exam-sessions (`prepare`, `start`) | Gate before an attempt exists |
| `findForStudent(examId, userId)` | `{ id, status }` or `null` | access-control (`ExamOwnerGuard`, `ExamInvitationGuard`, looked up at request time because invitations imports access-control) | Student access to an exam and its lobby |
| `countEligible(examIds[], tx?)` | `Map<examId, number>` of invitations not denied or revoked | exams (teacher exams index), grading | US-20 "Submitted 2/4", US-34 |
| `listParticipants(examId)` | `{ userId?, email, status, startedAt? }[]` | exam-sessions (monitor rows for students who never prepared), analytics | US-10, US-30 |
| `listForStudent(userId)` | `{ examId, status }[]`, status `joined` or `pending_approval` | exam-sessions (`GET /students/me/exams`) | US-21 |
| `sendPendingInvitations(examId)` | nothing | exams, on `exam.published` (I14) | Emails the invitations saved while the exam was a draft (I6) |
| `markStarted(examId, studentId, startedAt)` | nothing | exam-sessions, on `attempt.started` (I14) | Sets `startedAt` (I2) |

Listens to: `exam.published` (email and notify the invited students), `exam.cancelled` (notify them;
links stop working), `attempt.started` (set `startedAt`, I2).
Until those events exist, the two methods above are called directly (I14).
Publication calls `sendPendingInvitations` only after the Exam transaction commits. For pending
publication invitations, the delivery service claims rows atomically, records `lastSentAt` after
SMTP succeeds, and scans
pending invitations for still-sendable Published or Open exams on startup and every minute.
An interrupted or failed send is eligible again after a 15-minute lease while the entry window
and organization remain active. A crash after SMTP accepts an email but before the success
timestamp is stored can cause one duplicate email; the database notification is not duplicated.
Reinviting a denied or revoked address resets its send counter for the new invitation cycle.

**`notifications`**: `NotificationsService`

| Method | Returns | Called by | For |
| --- | --- | --- | --- |
| `notify(tx, { userIds[], category, type, title, body, payload?, targetUrl? })` | `send()`: call it after your transaction commits | every module | US-41 (decision N4). The rows are written with `tx`, so they exist only if your change commits; `send()` pushes `notification:new` to each user's open tabs. With `tx = null` it writes and pushes at once. `targetUrl` must be a path inside the app |

```ts
let send: SendAfterCommit = () => {}
await this.prisma.$transaction(async (tx) => {
  await tx.membership.create({ data: { … } })                        // your change
  send = await this.notifications.notify(tx, {
    userIds: [userId], category: 'update', type: 'organization.member_added',
    title: 'You were added to Northfield', body: '…', targetUrl: '/teacher',
  })
})
send()                                                                // after the commit only
```

`notifications` also exports `RealtimeService`, the handle on the open sockets (decision N6):
`disconnectSession(sessionId)` and `disconnectUser(userId)`. `SessionService` calls them whenever a
session ends (sign-out, a new sign-in, "sign out everywhere"). The Socket.IO gateway itself
(`notifications/realtime/realtime.gateway.ts`) authenticates each socket with the same rules as the
`AuthGuard` and puts it in the rooms `user:<id>` and `session:<sid>`.

`notifications` also exports `MailService.send({ to, subject, text, html? })`, the only way to send
an email (SMTP; Mailpit in development). It sends directly, with no queue: a failed send is logged,
and the person can ask for the email again (Resend).

**Sending real email (N7).** Mailpit needs no login. A real service does: set `SMTP_HOST`, `SMTP_PORT`,
`SMTP_SECURE`, `SMTP_USER` and `SMTP_PASSWORD` in `.env` (root `.env` for Docker, `apps/api/.env` for
`pnpm dev:api`). With a login the connection must be encrypted, or nothing is sent: `SMTP_SECURE=true`
for port 465, `false` for port 587 (upgraded with STARTTLS). For Gmail: a team Gmail account with
2-Step Verification and an **app password**, `smtp.gmail.com`, port 587, and `MAIL_FROM` with that same
address. A free Gmail account sends about 500 emails a day. The password lives only in `.env`, never in git.

**`files`**: `FilesService`

| Method | Returns | Called by | For |
| --- | --- | --- | --- |
| `assertUsable(fileId, userId, purpose)` | `{ id, mimeType, sizeBytes, originalName }`, else 422 on `fileId` | users (avatar), questions (image) | Owner and purpose check before linking a file |
| `openStream(fileId)` | `Promise<ReadStream>` (404 if the bytes are missing) | analytics | Read the bytes |
| `getDownloadUrl(fileId)` | a signed link, `/api/v1/files/<id>/content?exp&sig`, valid 10 to 20 min | users (avatar), questions, exams, grading, analytics | **You** decide who may see the file, then hand out the link (decision F5). Never a storage path |
| `createGenerated(tx, ownerId, 'export', name, mimeType, data)` | `{ id }` | analytics | G6 (not built yet) |

### Member 2 modules

**`questions`**: `QuestionsService`

| Method | Returns | Called by | For |
| --- | --- | --- | --- |
| `getOwnership(questionId)` | `{ organizationId, ownerId }` or `null` | access-control | Ownership guard |
| `bulkCreate(tx, organizationId, ownerId, drafts[])` | created question ids | import (commit) | US-15 |
| `validateImportDraft(input)` | canonical `QuestionInput` or `QuestionFieldErrors` | import (preview and commit) | Same DTO and question rules as manual creation; no writes |
| `updateAnswerKey(tx, questionId, { correctOptionIds?, referenceAnswer? }, reason, actorId)` | nothing | grading | G4. Validates against the current owned bank question, including archived rows, checks organization access, and audits the change in the caller transaction. |

**`exams`**: `ExamsService`

| Method | Returns | Called by | For |
| --- | --- | --- | --- |
| `countAdminOpen()` | Number of open Exams | `AdminDashboardService` | Dashboard overview |
| `organizationIdsForExams(examIds)` | Distinct organization IDs keyed by Exam | `AdminDashboardService` | Live dashboard organization totals |
| `listAdminExams(query)` | Filtered Exam page and total | `AdminService` | Administrative Exam listing |
| `adminExamLabels(examIds)` | Title and organization ID keyed by Exam | `AdminService` | Administrative Integrity case display |
| `getAccessInfo(examId, tx?)` | `{ organizationId, ownerId, status, type, code, windowStartsAt, windowEndsAt, durationMinutes, lateJoinMinutes }` or `null` | access-control, invitations, exam-sessions, integrity, location, grading, analytics | Ownership and state checks |
| `getByCode(code)` | the access info plus `title`, or `null` (a draft has no code) | invitations | `GET /public/exams/join/{code}`; the organization name comes from `OrganizationsService` |
| `getSummary(examId)` | `{ id, organizationId, title, status, type, code, windowStartsAt, windowEndsAt }` or `null` | invitations, location, grading | The invitations page heading (I17); the grading header |
| `listOwnedSummaries(ownerId, organizationIds[], statuses[])` | the owner's unarchived exams as `getSummary` gives them, latest window first | grading | US-34 grading index |
| `getReportInfo(examId, tx?)` / `getReportInfos(examIds[])` | `{ id, organizationId, ownerId, title, group, status, archivedAt, type, code, windowStartsAt, windowEndsAt, resultsVisibility, resultsPublishedAt }` | grading (results publication, student results), analytics | Report headers |
| `countOwnedByOrganization(ownerId, organizationIds[])` | `Map<organizationId, number>` | users (admin user detail) | `GET /admin/users/{userId}` exams per membership |
| `listForReports(filter)` | the owner's exams as `getReportInfo` gives them, filtered by status, organizations, group (case-insensitive) and window start | analytics | US-40 index and trend |
| `listCreatedBetween({ from, until })` | `{ id, status, createdAt }[]` | analytics | `GET /admin/statistics` |
| `listForStudent(examIds[])` | the non-draft exams among them, earliest window first, with `questionCount` | exam-sessions (`GET /students/me/exams`) | US-21 |
| `getFrozenQuestions(examId)` | frozen copies with position (E1) | analytics | What every student got |
| `frozenSelection(tx, examId)` | `{ id, questionId, position, frozen, frozenAt, imageFileId }[]` in exam order | exam-sessions (start), grading (outside a transaction it gets the Prisma client) | E1: scoring and review use the copy frozen at publish |
| `appendQuestions(tx, examId, ownerId, questionIds[])` | nothing | import (commit) | Imported questions join the owned draft |
| `updateFrozenAnswerKey(tx, examId, questionId, key)` | nothing | grading | G4. Under the caller’s parent Exam lock, validates against the target frozen copy and writes only its key. |
| `markClosed(tx, examId)` | nothing | exam-sessions (last attempt submitted, or session ended) | Exam lifecycle |
| `markInReview(tx, examId)` / `markResultsPublished(tx, examId)` | nothing | grading | L2, in the caller transaction under the parent Exam lock |
| `countActive({ organizationId, ownerId? })` | number of Published, Open, Closed or In review exams | organizations | O3, O4 |
| `countAdminOpen()` | number of Open Exams | access-control dashboard | Existing admin count |
| `readIntegrityExamHeaders(tx, teacherId, examIds[])` | owned exam headers in organizations where the teacher is a member | integrity | US-37 review screens |
| `listAdminExams({ page, pageSize, q?, matchingOwnerIds?, status?, type? })` | stable Exam page with owner ids | access-control | `GET /admin/exams`; when searching, UsersService supplies all owner ids matching the name, then AccessControl resolves page names and Attempt totals through their owning services |
| `organizationIdsForExams(examIds[])` | Exam-to-organization map | access-control | Group live Attempt totals; resolve names through OrganizationsService |

The admin Exam search still needs a Users-owned name-to-id lookup. It must use the same literal,
case-insensitive substring match as Exam title search, treating `%`, `_` and backslash literally.
It must supply the complete set of matching owner IDs before Exam filtering and pagination,
or explicitly signal that the results are incomplete so the caller can avoid serving a partial page.
The Exams service requires those IDs when `q` is present. AccessControl combines the Exam page
with `UsersService.getSummaries` and `ExamSessionsService.adminAttemptCounts` for the existing fields.

G4 corrections acquire the Exam lock before locking organization and membership access. Grading
updates the bank, updates the target frozen copy, and regrades the affected submitted answers in
one transaction. Each owner validates against its own state. A key that no longer fits either
copy fails the entire correction. Corrections only run while the Exam is Open, Closed or In review.
The public Grading endpoint accepts choice keys. The owner methods also support reference answers
for an internal caller that coordinates any necessary short-answer regrading.

Emits: `exam.published`, `exam.cancelled`, `exam.opened`, `exam.closed`.

`ExamPublicationModule` composes Exams, Questions, Organizations, Integrity, Location, Files,
Invitations and Audit without adding a dependency from `ExamsModule` to `InvitationsModule`.
Its owner-only bodyless POST locks the parent Exam, checks current membership and organization
state, validates persisted readiness through each owning service, freezes selected Question
content and image references, updates the Exam once and records `exam.published` in the same
Read Committed transaction. Repeated publication returns the existing code and current status.
`GET /exams/{examId}` returns draft settings or an owner-only published overview without answer
keys or invitation details.

For Import Save, `bulkCreate(tx: Prisma.TransactionClient, organizationId: string, ownerId: string, drafts: readonly CreateQuestionRequest[]): Promise<string[]>` validates every row before writing, reports `422` fields such as `rows.3.options`, creates questions in input order, and writes one `question.created` audit per row. Imported images are null. `appendQuestions(tx: Prisma.TransactionClient, examId: string, ownerId: string, questionIds: readonly string[]): Promise<void>` scopes the active draft Exam to the owner, claims it, appends associations after the highest position, and writes one `exam.questions_appended` audit. Both methods use the Import caller's transaction and propagate failures. The caller owns idempotency and final commit. It derives `ownerId` from the authenticated session, checks Exam ownership and current organization membership and writability, and supplies only Question IDs that QuestionsService validated as selectable for this Exam's owner and organization in the same transaction. For Import Save, those are the IDs returned by `bulkCreate`. `appendQuestions` is a trusted internal method, not a standalone endpoint for arbitrary Question IDs. Raw preview rows may be incomplete or invalid; `validateImportDraft(input: unknown)` returns canonical `QuestionInput` or field errors without persistence, and only validated drafts proceed to `bulkCreate`. Member 3 owns the final public preview representation and browser adapter because `draftFromQuestion` accepts a persisted `QuestionResponse`. The caller is `ImportService.saveQuestions` behind `POST /exams/{examId}/import-questions`: one transaction, `findOwnedDraftSettings`, then `bulkCreate`, then `appendQuestions`, with a Redis save id for idempotency (decision IM4).

**`exam-sessions`**: `ExamSessionsService`

The server's `ExamLifecycleService` scans due Published Exams and conditionally records
`exam.opened` once. Preparation creates one `invited` Attempt per student and Exam. The authenticated
student acknowledges the Exam rules through `POST /attempts/{id}/rules/accept`; the server
records `Attempt.rulesAcceptedAt` once. Preparation, acceptance and start re-evaluate persisted
Integrity and, for on-site Exams, Location evidence together with that timestamp. Start locks the
Exam, organization, invitation and Attempt in that order, assigns frozen ExamQuestions once,
sets a database-time deadline, updates the invitation's `startedAt`, and audits in one transaction.
It returns the personally assigned frozen question text, type, options in the saved option order,
points, signed image links and timing, but never frozen answer keys or grading metadata. Attempt
`GET /attempts/{id}` recovers persisted Attempt status, timing and saved Answer versions without
creating or changing an Attempt. It reuses the frozen student projection while the Attempt is
active and before its own deadline; locked, expired and submitted Attempts receive no renderable
questions. Submission, automatic timeout, live monitoring and teacher actions remain later work.

`PUT /attempts/{attemptId}/answers/{questionId}` saves only a personally assigned Question.
The student sends version 1 for the first answer and exactly the next integer for each change;
an exact retry returns the original receipt even after the deadline or submission, without a
write, while stale or conflicting content returns 409.
An empty choice selection or null Short Answer text clears the answer. Non-null Short Answer
text must contain a nonwhitespace character, contain no NUL, and fit within 10,000 Unicode
code points. Accepted text is preserved as supplied. The service checks the frozen type and
option IDs, current invitation and organization eligibility, and Attempt state. It locks Exam,
Organization, Invitation, then Attempt in one transaction, so compliant lifecycle writers
cannot submit or lock the Attempt between validation and the Answer write. A new version
samples `clock_timestamp()` after the validation reads and version check, immediately before
issuing the write. The sample must be strictly earlier than the personal deadline and supplies
`savedAt`. The write and commit can complete after that sampled decision. Autosaves do not
create audit rows (S8).

| Method | Returns | Called by | For |
| --- | --- | --- | --- |
| `getAttemptAccess(attemptId, studentId)` | `{ id, examId, studentId, status }` or `null` | access-control Attempt ownership, Exam type and invitation guards; integrity and location (lobby checks, events) | Owner-scoped Attempt context |
| `readIntegrityAttempt(tx, attemptId)` | `{ id, examId, studentId, status, submittedAt }` or `null` | integrity | Server events, out-of-area, cases, reports |
| `lockStudentAttempt(tx, examId, attemptId, studentId)` | `{ status, endsAt, submittedAt }` or `null`, row locked | integrity, location | Caller holds the Exam lock (`lockForSession`) |
| `listIntegrityAttempts(tx, examId, attemptIds[])` | attempt IDs, student IDs and statuses for an exam | integrity | US-37 review list |
| `adminAttemptStats(startOfToday)` | total, created today, in-progress and submitted Attempt counts | `AdminDashboardService` | Dashboard overview |
| `adminLiveAttemptStats()` | live, disconnected and locked Attempt counts, with live counts by Exam | `AdminService` | Admin sessions and live dashboard |
| `adminAttemptCounts(examIds[])` | `Map<examId, number>` of all Attempts | `AdminService` | Exam listing student totals |
| `AttemptTransitionsService.lock/unlock/submit(tx, ...)` | conditional state transition; submit returns a post-commit event callback | integrity, teacher actions, exam closure | Caller holds Exam, Organization, Invitation, Attempt locks in that order and owns transaction commit |
| `countSubmitted(examIds[], tx?)` | `Map<examId, number>` of attempts with a submit time | exams (teacher exams index), grading | US-20 Submitted column, US-34 |
| `prepare` / `acceptRules` | authoritative gate state | student HTTP routes | `invited` → `ready` only after system, applicable location and rules acceptance |
| `AttemptTransitionsService.lock(tx, attemptId, reason, actor)` / `unlock(...)` | new status | integrity, location | Violation rule, `OUT_OF_AREA` |
| `AttemptTransitionsService.submit(tx, attemptId, reason)` | new status and `afterCommit` callback | integrity (auto-submit rule) | `SubmitReason` `violation_rule` |
| `markFlagged(tx, attemptId, reason)` | new status | integrity | Alerts or similar answers |
| `markConnection(attemptId, 'disconnected' \| 'reconnected')` | new status | integrity (heartbeats) | Disconnected state |
| `markGraded(tx, attemptId)` | new status | grading | Every score confirmed |
| `listAttempts(examId)` | `{ attemptId, studentId, status, startedAt, submittedAt }[]` | grading, integrity, analytics | Per-exam lists |
| `listAnswers(examId, questionIds[], tx?)` | `{ id, attemptId, questionId, selectedOptionIds, text }[]` of submitted attempts only | grading (scoring, regrade, statistics, review queue), analytics | Final answers |
| `getSubmittedAnswer(answerId)` | the answer with `examId` and `studentId`, or `null` when unknown or not submitted | grading | US-35 answer review |
| `getStudentIds(attemptIds[])` | `Map<attemptId, studentId>` | grading | Student names in the review queue and the integrity panel |
| `getSubmittedAttempts(attemptIds[])` | `Map<attemptId, { studentId, submittedAt }>` | grading | US-36 similar answers: who and when |
| `listAnswerIds(attemptId)` | answer ids | grading | US-36 similar answers of one attempt (integrity report) |
| `countReceivedQuestions(examId, questionIds[])` | `Map<questionId, number>` of submitted attempts that received it | grading | With `drawCount`, rates count only students who got the question |
| `listSubmittedAttempts(examIds[], tx?)` | `{ id, examId, studentId, status, startedAt, submittedAt, questionIds }[]`, by submit time | grading (results publication), analytics | Scores per attempt; `questionIds` is empty when the exam gave every question |
| `listStudentSubmissions(studentId)` / `getStudentSubmission(examId, studentId)` | `{ id, examId, submittedAt }` of submitted attempts only | grading | US-39 student results |
| `listReceivedQuestions(attemptId)` | `{ questionId, optionOrder }[]` in the order the student saw them | grading | US-39 per-question correction |
| `listAttemptTimes({ from, until })` | `{ startedAt, submittedAt }[]` of attempts started in the range | analytics | `GET /admin/statistics` |

Emits: `attempt.started`, `attempt.submitted`.

`AttemptTransitionsModule` exports the transition service without importing Integrity. A caller
must obtain the parent locks in the order Exam → Organization → Invitation → Attempt before
calling it, and must invoke the returned `afterCommit` callback only after its transaction
commits, using the application's shared `attempt.submitted` event emitter. Unlock leaves all
IntegrityEvent rows and their cumulative violation count untouched. A new counted violation
after unlock may therefore trigger `lock_after` again immediately. The current Integrity
consumer on incoming main still locks Attempt first and imports `ExamSessionsModule`; its
controlled integration must change that lock order and import `AttemptTransitionsModule`.

For the later Socket.IO transport milestone, connection identity is per Attempt, never global
user presence. Reject a second active connection before takeover and ask Integrity to record
`SECOND_SESSION`. Record one `DISCONNECTED` event only after a confirmed connection-loss
episode; record `RECONNECTED` only when that episode ends through an authenticated reconnection.
These three server events use Integrity's `recordServerEvent(tx, attemptId, type)` and never
increase violations. The authorized teacher monitor subscribes to the existing post-commit
`INTEGRITY_ALERT` event and broadcasts `monitor:update`; a reconnecting monitor reloads its
authoritative snapshot because events missed while offline are not replayed. No second gateway
or event bus is introduced by this contract.

Revocation after start is currently refused by invitation decision I5. Forced Exam termination
may call `submit(tx, attemptId, 'session_ended')` for each active Attempt after the canonical
locks; ending the entry window alone does not submit a running student's personal Attempt.
The controlling caller must invoke each submission callback only after commit.

`exam-sessions` also serves the student dashboard, `GET /students/me/exams` (US-21, `StudentExamsService`), by
calling invitations, exams, organizations and users. It lives here, not in `exams`, because `invitations`
already imports `exams`, and its "In progress" tab will need this module's attempts.

### Member 3 modules

**`grading`**: `GradingService`

| Method | Returns | Called by | For |
| --- | --- | --- | --- |
| `listSimilarityForAttempt(attemptId)` | `AttemptSimilarityItem[]` (contracts): `{ pairId, examId, questionId, questionNumber, score, status, decidedAt, ownAnswerId, otherAnswerId, otherAttemptId, otherStudent }`, highest score first, no answer texts | integrity (report) | US-37 timeline (built with US-36) |
| `getResultsSummary(examId)` | per-attempt totals | analytics | Same owner; listed so the boundary stays clear |

Listens to: `attempt.submitted` (score QCM from the frozen key, queue short-answer suggestions,
create `AnswerGrade` rows); `exam.closed` (queue the similar-answers check, US-36, G10).
Calls: `IntegrityService.openCase` when a similarity pair is escalated (S5).
Emits: `results.published`.

**`analytics`**: `AnalyticsService`

| Method | Returns | Called by | For |
| --- | --- | --- | --- |
| `platformStatistics(filters)` | platform metrics | access-control | `GET /admin/statistics` |

**`import`** exports nothing; it calls exams and questions.

**`ai-client`** (used by grading and analytics; decision G9; it also owns the teacher help assistant route `POST /assistant/ask`, G14):
- `AiClientService`: `scoreShort(input, signal?)`, `streamShortScore(input, signal?)`, `streamAsk(question, signal?)`, `health()`, and
  `similarity(questionId, answers: { answerId, text }[], threshold, signal?)` → `{ answerAId, answerBId, score }[]` for US-36.
- `AiJobQueue`: `enqueue(queue, id)` and `process(queue, { run, onGiveUp }, { timeoutMs, maxAttempts, backoffMs })`,
  a small Redis queue on the shared client. Grading queues answer ids on `short-score` and exam ids on `similarity`, and saves the results itself.

The AI service contract is in [api/ai-service.md](api/ai-service.md).

### Member 4 modules

**`access-control`**: guards and `AuditService`

| Export | Used by | For |
| --- | --- | --- |
| `AuthGuard` (global, see [Authentication and sessions](#authentication-and-sessions)), `@Public()`, `@Roles(...)`, `OrganizationMemberGuard`, `ExamOwnerGuard`, `AttemptOwnerGuard`, `QuestionOwnerGuard`, and their Socket.IO versions | every controller and gateway | The [authorization matrix](authorization-matrix.md) |
| `AuditService.record(tx, { actorId, action, targetType, targetId, organizationId?, details?, ip? })` | every module, on every create, update and delete (S8) | `GET /admin/audit-events`, grading history (G3) |

The guards get their facts from `UsersService.getAccessProfile`, `OrganizationsService.getMembership`,
`ExamsService.getAccessInfo`, `ExamSessionsService.getAttemptAccess` and
`QuestionsService.getOwnership`. The administrative Exam search uses
`UsersService.findIdsByName(query)` and resolves owner names with `UsersService.getSummaries`.
Access Control resolves Exam Sessions at request time through Nest’s `ModuleRef` because
Exam Sessions imports Access Control. The guard caches the owner-scoped Attempt and Exam
status on the request for downstream guards.

**`integrity`**: `IntegrityService`

| Method | Returns | Called by | For |
| --- | --- | --- | --- |
| `getPolicy(examId)` | `{ securityLevel, violationRule, violationThreshold }` (default when none, S1) | exam-sessions (start), exams (overview) | Rules applied during the exam |
| `countAlerts(attemptIds[])` | alerts per attempt | analytics | US-40 |
| `openCase(tx, { attemptId, source, similarityPairId? })` | case id | grading (escalate) | US-36, US-37 |
| `getDecisions(examId)` | `{ attemptId, decision, penaltyPoints }[]` | grading (results publication), analytics | S4 |
| `countEventsByType(since, until)` | `{ type, count }[]` | analytics (admin statistics) | US-40 |
| `hasOpenCases(examId)` | boolean | grading | Blocks results publication |
| `listOpenCases(examId, tx?)` | `{ id, attemptId, source, latestViolationType }[]`, oldest first | grading (overview) | The overview's Integrity panel. Both reads use the caller's transaction when supplied |

Listens to: `attempt.submitted` (flag the attempt if it has alerts to review).
Emits: `integrity.alert` (exam-sessions uses it to invalidate the teacher monitor snapshot). Integrity itself calls `notify(...)`
to alert the exam owner.

**`location`**: `LocationService`

| Method | Returns | Called by | For |
| --- | --- | --- | --- |
| `getRule(examId)` | rule without the room-code secret, or `null` | exam-sessions (lobby gates), exams (publish check for on-site exams) | US-18, US-23 |
| `recordManualAdmit(tx, attemptId, actorId)` | nothing | exam-sessions (`actions/admit`) | US-33 |
| `listChecks(attemptId)` | checks with result and distance | integrity (report) | US-37 |

Listens to: `attempt.started` (schedule the 5-minute rechecks for on-site exams), `attempt.submitted`
(stop them).

### Domain events

Events are emitted in-process with `@nestjs/event-emitter`, **after** the transaction commits, so a
listener never sees a change that was rolled back. A listener that does slow or retryable work (AI,
email) puts a job on the Redis queue instead of doing the work in the listener. The payload types live
in `apps/api/src/common/events.ts`.

| Event | Producer | Payload | Consumers |
| --- | --- | --- | --- |
| `exam.published` | exams | `{ examId, ownerId, code }` | invitations |
| `exam.cancelled` | exams | `{ examId, reason? }` | invitations |
| `exam.opened` | exams | `{ examId }` | exam-sessions (notify ready students "exam is open") |
| `exam.closed` | exams | `{ examId }` | emitted after committed closure; grading checks readiness and queues the similar-answers check (G10) |
| `attempt.started` | exam-sessions | `{ attemptId, examId, studentId, startedAt, endsAt }` | invitations, location |
| `attempt.submitted` | exam-sessions | `{ attemptId, examId, studentId, submittedAt, reason, answers: [{ answerId, questionId, selectedOptionIds, text }] }` | grading, integrity, location |
| `integrity.alert` | integrity | `{ attemptId, examId, type, severity, occurredAt, violationCount }` | exam-sessions |
| `results.published` | grading | `{ examId }` | analytics |

Socket.IO events (browser ↔ server) are a different thing, listed in
[api/socket-events.md](api/socket-events.md).

### Who depends on whom

The arrows point from the caller to the module it calls or listens to. The build order below follows
from it: the modules at the bottom have to exist, at least as stubs, first.

```mermaid
flowchart TD
    AC[access-control M4] --> USERS[users M1]
    AC --> ORGS[organizations M1]
    AC --> EXAMS[exams M2]
    AC --> ES[exam-sessions M2]
    AC --> Q[questions M2]
    INV[invitations M1] --> EXAMS
    ES --> INV
    ES --> EXAMS
    ES --> INT[integrity M4]
    ES --> LOC[location M4]
    INT --> ES
    LOC --> ES
    IMP[import M3] --> Q
    IMP --> EXAMS
    IMP --> FILES[files M1]
    IMP --> AIC[ai-client M3]
    GR[grading M3] --> EXAMS
    GR --> Q
    GR --> ES
    GR --> INT
    GR --> AIC
    AN[analytics M3] --> GR
    AN --> ES
    AN --> FILES
    ORGS --> EXAMS
    ORGS --> USERS
    USERS --> AUTH[auth M1]
    ALL((every module)) --> NOTIF[notifications M1]
    ALL --> AUDIT[AuditService M4]
```

ExamSessions and Integrity call each other (gates and commands one way, policy and alert counts the
other). Nest needs `forwardRef()` for that pair; keep it to these two modules.

## API surfaces

| Surface | Contract | Notes |
| --- | --- | --- |
| Public HTTP API, `/api/v1` | [api/openapi.yaml](api/openapi.yaml) | Error codes in [authorization-matrix.md](authorization-matrix.md#response-codes) |
| Socket.IO, `/socket.io` | [api/socket-events.md](api/socket-events.md) | Event names and payload types live in `packages/contracts` |
| Internal AI service | [api/ai-service.md](api/ai-service.md) | Only the `api` container calls it (`AI_SERVICE_URL`) |

## Authentication and sessions

- Browser authentication uses a secure, HTTP-only session cookie. Tokens are never stored in `localStorage`.
- The cookie is `evalune.sid` (`HttpOnly`, `SameSite=Lax`, `Secure` in production). It holds only a
  signed random id; the session (`{ userId, absoluteExpiresAt }`) lives in Redis under `sess:<id>`,
  and `user-sessions:<userId>` lists a user's sessions (decisions.md A1, A2). A session ends after
  8 hours without a request or 24 hours after sign-in (30 days with "remember me") (A19).
- **Every HTTP route requires a session by default.** A global `AuthGuard` checks it and the user's
  status on each request. To open a route to visitors, mark it `@Public()`
  (`modules/access-control/decorators/public.decorator`). To know who is calling, use
  `@CurrentUser() user: SessionUser`; role and ownership guards read `req.auth`
  (`{ userId, role, status, emailVerified, onboarded, deleted }`) instead of querying the user again
  (decisions.md B2).
- Errors: throw `new AppError(status, code, message)` (`common/errors/app-error`) with a code from
  `ErrorCode` in `packages/contracts/src/errors.ts`; the global filter answers `{ code, message }`.
  DTO validation failures answer `422 VALIDATION_FAILED` with `fieldErrors` (B1).
- A GET never changes data: `POST`, `PUT`, `PATCH` and `DELETE` from another origin are refused
  (`403 ORIGIN_NOT_ALLOWED`), which is our CSRF protection (B3). `APP_URL` must be the exact address
  users open.
- `@evalune/contracts` is compiled to CommonJS in `packages/contracts/dist/`, so `apps/api` and `apps/web` can
  import its values (enums, constants) as well as its types. The root `dev:*`, `build`, `typecheck` and `test`
  scripts build it first; after changing a contract, restart a running dev server (B6).
- **Web app:** `useSession()` (`apps/web/src/lib/session.tsx`) gives every page the signed-in user, or
  why nobody is signed in. Put a page that needs a signed-in user with a chosen role under the
  `RequireSession` layout route in `apps/web/src/app/routes.tsx`: visitors go to sign-in, an expired
  session to "Your session expired", a user without a role to the role step, each coming back to the
  page afterwards. Call the API with `api()` (`apps/web/src/lib/api.ts`): a 401 from any call ends the
  session in the app, and the guard redirects. Role checks per page belong to the role guards (Member 4).
- **Shared web pieces** (US-03, US-41, US-42): signed-in pages render inside the shells in
  `apps/web/src/components/shell/` (add your route and its path in `BUILT_PATHS` to replace its
  "coming soon" page, W2); `useToast()` shows a message; `@/lib/upload` with `FileUploader`
  uploads one file with progress, then you send only its id (check it with
  `FilesService.assertUsable`); `useNotifications()` gives the unread count and `subscribe()` for live
  notifications. Building blocks (`Panel`, `Dialog`, `Menu`, `Segmented`…) are in `packages/ui`.
  Pictures and examples of all of them: [ui-components.md](ui-components.md).
- OAuth providers are `google` and `42`, using PKCE and `state` (A35 to A44). The API runs the whole
  flow; the web app only links to `/api/v1/auth/oauth/{provider}/start` and shows the page the
  callback sends it to. The redirect URI is `APP_URL` + `/api/v1/auth/oauth/{provider}/callback`, so
  register one per way of running the app (development and production-style). Client ids and
  secrets are server configuration only (`OAUTH_*` in `.env`). Never commit real OAuth credentials.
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
| Mail inbox | <http://localhost:8025> (`MAILPIT_UI_PORT`) | not published: only `proxy` is reachable from outside. To read test emails, start with `docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build` |

`docker-compose.dev.yml` only adds port mappings (bound to `127.0.0.1`) so programs on your machine
can reach Postgres `5432`, Redis `6379`, the AI service `8000`, Mailpit SMTP `1025` and the Mailpit inbox
`MAILPIT_UI_PORT`. `docker-compose.yml` alone publishes only the proxy's HTTP and HTTPS ports.

### First-time setup

```bash
corepack enable                              # once per machine: provides pnpm
pnpm install
cp .env.example .env                         # replace every CHANGE_ME
cp apps/api/.env.example apps/api/.env       # put the same Postgres password in DATABASE_URL
```

Set `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `ADMIN_NAME` in both files. While no admin exists, the API
creates this account when it starts (`FirstAdminService` in the auth module, decision A52); afterwards the
values are ignored.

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
pnpm db:tunnel          # optional: open the database to this machine only (127.0.0.1:5432)
pnpm db:tunnel:stop     # close it; do this before pnpm dev:infra, which uses the same port
docker compose down     # stop; add -v only if you want to DELETE the database
```

The API container applies committed migrations on start (`prisma migrate deploy`).

Each container receives only the `.env` variables listed under its `environment:` in `docker-compose.yml`
(the API does not get the OpenAI key or the database password, only `DATABASE_URL`). A new API setting
must be added to `.env.example` and to that list, or the container will not see it.

In this mode the database has no port on your machine, so Prisma Studio (`pnpm --filter @evalune/api exec
prisma studio`) cannot reach it. `pnpm db:tunnel` starts a small container from the API image
(`infra/docker/db-tunnel.js`) that forwards `127.0.0.1:5432` to the `db` service; `apps/api/.env` then works
as in development.

Before opening a pull request, run from the repository root: `pnpm lint`, `pnpm typecheck`, `pnpm test`
and `pnpm build`.

### Student examination connection supervision (US-27)

AttemptConnectionsGateway shares the existing root Socket.IO authentication
middleware and session revocation. It additionally rechecks Redis session
identity and active student role on each exam message. Generic notification
presence does not own examination connections. Per-Attempt serialization prevents
overlapping joins and retired sweeps from replacing a newer owner. A socket
supervises one Attempt. Ownership is process-local and bounded by grace expiry.

Start assigns the Questions once and returns lifecycle metadata. An authenticated
Resume or direct secure route can discover Attempt status and timing through
credential-free HTTP Recovery. In the secure route, StudentExamSession joins the
Attempt socket and then requests protected Recovery. The same opaque credential
identifies the socket generation on reconnect and authorizes protected Recovery
and Answer PUT. The Recovery response identifies its access mode as metadata or
protected. Discovery updates lifecycle and timing without overwriting admitted
content for the same lifecycle state. Only a fresh protected read can reopen
answering. A new lease can replace an outstanding protected read from a retired
connection. Each protected request has an eight-second timeout. The credential
is scoped to the Attempt, student and authenticated browser session, and rotates
on replacement. Clients keep it in memory and send it in
X-Exam-Connection on HTTP requests. Recovery responses prohibit caching.

HTTP checks the live, unexpired socket generation after taking the canonical
Exam, Organization, Invitation and Attempt locks and before reading protected
content or entering the Answer protocol. That check admits the request. A socket
retiring afterward cannot cancel an admitted transaction. The database locks
serialize subsequent operations, and the deadline is still checked before a new
write. A reconnect's current credential can reconcile the original version and
payload. An exact retry returns the original saved receipt without a new version.
A competing or retired credential cannot reconcile receipts or mutate Answers.

The frontend gates interaction and new autosave writes on successful ownership,
protected Recovery and fullscreen. Existing writes can settle while the socket is
interrupted. Outstanding immutable operations and newer drafts survive same-route
reconnect together with flags, Question position and the authoritative countdown.
A full reload restores acknowledged Answers and versions after joining, with
explicit fullscreen re-entry. Dashboard Resume in the same document can use a
short-lived in-memory handoff while a prior socket close is still in flight.
Unsent edits, flags and Question position are in-memory only. A refresh overlapping a still-healthy previous transport can
receive SECOND_SESSION and can Resume again once that lease retires.

The student exam list reports a shared database clock, each scheduled Lobby
opening, and the current entry availability. Remote and on-site preparation
use the interval from 15 minutes before the start window through its exclusive
end. Start opens at the inclusive start boundary, even if the Exam opening
worker has yet to update Published to Open. On-site late join is already
reflected in the stored end of the entry window. Under E10, Start uses the
database clock for actual `startedAt` and sets `endsAt` once. New remote Attempts
receive duration from actual Start. New on-site Attempts receive duration from
scheduled opening. Both include explicit extra seconds. A Start at or beyond
the personal deadline is rejected before Question assignment. Manual admission
can satisfy the on-site Location gate within the ordinary entry window.
Recovery, Answer writes, and timeout use the persisted deadline, including for
Attempts started before this change. Add time extends that persisted deadline directly. Entry closure, nominal on-site ending and active Attempt
deadlines are separate inputs to future Exam closure and monitoring. US-30
must preserve active Attempts and their supervision until their personal
deadlines, including Attempts with extra time.

Dashboard, Details and Waiting Room refresh at schedule
boundaries and on return to the page. The listing grants no permission to
prepare, check in, or start.

### Student submission and timeout (US-29)

Student submission is a bodyless HTTP command. Authentication, Exam and invitation
eligibility, and the current exam connection credential authorize a new submission.
The persisted Attempt is the idempotency boundary. An optional Idempotency-Key is
accepted, but neither a changed key nor a retry creates another submission. An
authenticated student with continued access can read the terminal receipt with
or without their former credential. The receipt preserves the submission time and
reason, and reports the current terminal status. It contains no Questions, Answers
or grading data.

After locking Exam, Organization, Invitation and Attempt, the API samples the
database clock. An eligible in-progress Attempt submitted before its deadline uses
student. At or after the deadline, a started in-progress, disconnected or locked
Attempt uses time_up. That sample is the persisted submission timestamp.
The canonical transition records the audit and reads final persisted Answers in
the same transaction. Answer writes serialize with that transaction, and an
exact-version Answer retry stays read-only. The existing grading listener receives
attempt.submitted on the application event bus after commit. This in-process
delivery has no durable retry guarantee. Submission sends no separate student
notification. The separate results publication workflow owns those notifications.

The API scans persisted deadlines at startup and every five seconds. A scan
handles at most 25 candidates and never overlaps another local scan. Its rotating
cursor lets later Attempts progress even when a particular Attempt fails. Under
light load an overdue Attempt is normally detected within five seconds, plus
queueing and transaction time. A backlog, lock contention or retries can extend
that delay. Answer writes stop at the deadline even while finalization is pending.
The worker rereads the deadline and status under the same locks, so committed
extensions and concurrent finalizations are respected. Parent Exam closure is a
separate lifecycle operation and remains part of US-30.


### Student browser Integrity reporting

The secure student route starts monitoring after policy verification and
protected Recovery for an in-progress Attempt with a current lease. The
fullscreen owner supplies actual exit edges. An ephemeral queue sends up to
100 events at a time and retries ambiguous requests with the same UUIDs and
payload. The API checks eligibility and lease ownership under the same lock
order as Answer writes and samples the database clock before accepting new
events. While ownership and parent eligibility still hold, an inactive
Attempt can only replay saved IDs with matching content. A discarded log-only event has no
receipt to replay. When a lease has ended, Recovery remains the source for
terminal status. Receipts supply warning IDs, counts and the committed
Attempt status. The UI reconciles status through the existing Recovery flow.

Queued observations are scoped to the authenticated Attempt. Connection loss
pauses delivery, and an observed lock discards observations waiting behind the
batch that triggered it. A 429 discards the rejected batch. After a confirmed state check, resuming reporting keeps unsent observations
and skips the rejected batch. Policy verification failure
pauses editing instead of selecting a local security policy.


### Teacher live monitor

ExamSessions serves owner- and organization-scoped snapshots of Attempt status, persisted nonempty
Answers and the latest Integrity alert. A snapshot uses one read transaction, returns up to 50
Attempts and exposes neither Answer content nor exam connection credentials. The authenticated
realtime gateway scopes each subscription to one Exam and emits `monitor:update` to invalidate the snapshot.

The existing Exam lifecycle job opens due Exams and closes them once the start window has elapsed
and no started Attempt needs finalization. The teacher's explicit End operation holds the Exam,
organization and invitation locks before using the shared submission transition. It commits the
closure and affected submissions together, then dispatches submission events and notifications.
Expired Attempts retain the timeout reason. The existing invitation policy rejects revocation after
Start and pre-start revocation prevents entry. The monitor excludes revoked, unstarted Attempts.
Active revocation still needs a cross-member decision on Attempt status, grading and student receipts
under [issue #86](https://github.com/oussama-el1/Evalune/issues/86).


### Teacher interventions

Individual action routes derive the Exam from the Attempt. They lock the Exam, verify owner and
writable organization membership, and lock the eligible invitation and Attempt before deciding
against database time. A UUID v4 idempotency key identifies the normalized command within the
teacher and target scope. The same transaction records the command and receipt in the append-only
audit log and persists notifications. Audit details store the action and a command fingerprint.
Private message text is saved only in recipient notifications. A replay rechecks current teacher
authorization and, for an individual target, the joined invitation. An identical retry returns
the saved receipt and a different payload using the same key returns a conflict. Exam broadcasts
lock the final joined invitation rows before persisting notifications.

Lock, unlock and force-submit call the shared transitions. Unlock restores a running state only if
the original student has a live lease. Otherwise the Attempt remains disconnected until the next
authorized join. Force-submit uses the timeout reason when the personal deadline has elapsed.
The after-commit event reaches the grading listener and the exam-scoped teacher monitor.
The current Student lease receives a data-free invalidation and reloads authoritative Recovery.

On-site admission records `admittedAt` for an unstarted eligible student during the ordinary entry
window and writes a successful manual LocationCheck with no measured values (S7). The existing
readiness check uses the admission for Location while still requiring system verification and
rules acceptance. Active invitation revocation remains prohibited by I5. Pre-start revocation
denies preparation and admission, and US-30 closure ends the remaining active access.

### Integrity lifecycle boundaries

Pre-start invitation revocation, system checks, Location checks, Start and teacher admission
serialize on the parent Exam before touching the organization, invitation and Attempt.
A revoked invitation stops further gate writes and protected access. I5 rejects revocation
after Start. Teacher lock, force-submit and Exam End provide post-Start interventions.

An active Location recheck verifies the current exam connection lease and PostgreSQL clock
under the same parent and Attempt locks used for browser Integrity. A confirmed out-of-area
result can lock the Attempt and emit the existing alert only after those checks.

Student Secure Exam uses the Exam type from protected Recovery to load the student-safe
Location rule. The first check is due five minutes after actual Start. Each saved active
batch is stamped with PostgreSQL time and supplies the next five-minute anchor through
protected Recovery. An unavailable map position can still be recorded as unverified and
the request IP can still be checked. Initial checks and manual admission stay in the lobby
and do not move the active schedule.

Checks run while the student holds active, owned, fullscreen access. If that access is
interrupted, an overdue check runs when eligible access returns. Only one operation runs
at a time. An ambiguous response triggers protected Recovery to find any saved result.
When no result is confirmed, a short retry delay limits traffic without treating the
request as a completed interval. The browser stores only a short-lived retry timestamp
in the tab, and Recovery remains the source of the schedule. Location observations are
not persisted as coordinates by the API.

The teacher Integrity indexes use one read-only SQL aggregate over Integrity events and
cases, Attempt IDs, and escalated Similarity pairs. The Exams owner supplies the teacher
and membership scope. The join lets PostgreSQL page by alert count and severity before
hydrating rows through the owner services. It returns counts and IDs without Answer
content or grades. The individual report reads its score from Grading. Before Results
publication, the score is available only when submitted Answers have final grades and
short Answers are confirmed. After publication, it uses the stored total and maximum.

### Integrity case migration rehearsal

Rehearse the upgrade on a disposable PostgreSQL instance with the same major version as
release. Set a dedicated database URL and confirm the database name and host before
running Prisma. Use a sanitized populated dump from the release baseline, or apply the
mainline migrations to the disposable database and seed representative Attempts,
Similarity pairs, and existing cases. Record case counts, IDs, and pair links before
the upgrade. Check for duplicates by grouping non-null `similarity_pair_id` values with
`attempt_id` and requiring that no group has more than one row. Investigate existing
escalated pairs without a case for each Attempt before the release.

Quiesce application writers through both migrations. The first migration drops the old
unique index on the pair alone and the second installs uniqueness on the Attempt/pair
combination. From `apps/api`, run `prisma migrate deploy` followed by
`prisma migrate status` using the workspace Prisma binary and disposable URL. Confirm
both migration records succeeded, all pre-upgrade cases and links survived, and
PostgreSQL reports the new index as unique and valid. In a rolled-back test transaction,
verify that two different Attempts can share one pair, a repeat of either Attempt/pair
fails with SQLSTATE `23505`, and cases with a null pair still work. Exercise escalation
and Results publication against the disposable database, including retry and rollback
on a second-case failure. If the upgrade fails, retain the logs, restore the disposable
snapshot and resolve the failure before repeating the rehearsal.
