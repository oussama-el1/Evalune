# Design decisions

The decisions behind the data model and the product rules the specification left open. The tables
themselves are in [database.md](database.md); this page says **why** they look the way they do and
what each decision means for the build.

## Conventions for every table

| ID | Decision | Why |
| --- | --- | --- |
| C1 | Primary keys are UUID v7: `String @id @default(uuid(7)) @db.Uuid` | Ids appear in URLs; integers are guessable and reveal how many rows exist. v7 is time-ordered, so indexes stay compact
| C2 | Every time is `timestamptz(3)` in UTC. Every table has `createdAt`; tables whose rows change also have `updatedAt`. Append-only tables (events, audit, checks) have no `updatedAt` | The server timer and exam windows must be unambiguous across time zones
| C3 | Prisma models are PascalCase singular with camelCase fields; tables and columns are mapped to snake_case (`@@map("exam_invitations")`, `@map("created_at")`) | Readable SQL in `psql`, idiomatic TypeScript
| C4 | Enum values are lower snake_case (`in_review`, `results_published`, `on_site`). Exception: integrity event codes stay UPPER_SNAKE (`TAB_HIDDEN`) because the specification and the screens show them as codes. The web app turns values into labels | The specification already uses `qcm_single` and `on_site`; one spelling everywhere
| C5 | Enums are Prisma enums, mirrored with the same spelling in `packages/contracts` | Generated TypeScript types; the database refuses unknown values
| C6 | Points and scores are `Decimal(6,2)`, sent as JSON numbers by the API | Partial credit and penalties make fractions; `Float` gives rounding errors on grade sheets
| C7 | Foreign keys stay in the database even between modules, but a module's code never `include`s or queries another module's model. It calls that module's exported service | The database keeps the data consistent; the module rule keeps the code independent. Checked in code review
| C8 | Tables used by another module's screens carry copies of the ids they are filtered by (for example `AnswerGrade.examId`, `IntegrityEvent.examId`), filled when the row is created | A module cannot join another module's tables, so it needs its own copy of the filter key
| C9 | Every relation has a deliberate delete rule: **Cascade** for parts that mean nothing alone (memberships, exam questions, answers, import rows, events of an attempt); **Restrict** for history and for files (attempts, grades, results, any file in use); **SetNull** for optional "who did it" pointers | Deleting must never silently erase exam history. `Restrict` on files gives "a file is deleted only when nothing uses it" for free
| C10 | `jsonb` only for data that is always read whole and never filtered or joined: organization settings, notification payload, question options, the frozen exam question, import row drafts and issues, audit details, integrity event details, system-check results, export filters | Anything filtered, joined or counted gets real columns

## Accounts, sessions and users (Member 1)

| ID | Decision | Why
| --- | --- | --- |
| A1 | Sessions live in Redis (express-session + connect-redis), with a Redis set per user listing their session ids. There is no session table | The admin can list and revoke a user's sessions, and suspending a user revokes all of them |
| A2 | The session stores only the user id. Role, status and memberships are read from the database on every request | "A role change applies on the next page load", and a suspension or removal takes effect immediately
| A3 | A new account gets the role `student` and `onboardedAt = null`. `POST /auth/onboarding` may switch it to `teacher` once. Only the seed or an admin can make an admin | Guards never deal with an empty role; nobody can make themselves admin
| A4 | Email-verification and password-reset tokens share one `AuthToken` table with a `type`. Only a SHA-256 hash of each token is stored, with an expiry and a used time | A stolen database does not give working links; each token works once
| A5 | Emails are stored lower-cased and trimmed, unique | `Ana@x.com` and `ana@x.com` are the same person, and invite-only exams match by email
| A6 | Account states: `status` is `active` or `suspended` (with `suspendedAt` and `suspendReason`) on users and organizations. "Pending verification" is not a status: it means `emailVerifiedAt` is empty | One source of truth per state
| A7 | Deleting a user anonymizes them: email, name, password and avatar are wiped, `deletedAt` is set, sessions are revoked, the id stays. Nothing that identifies the person is kept | Attempts, grades and the audit log point at users; a hard delete would break students' results and evidence. Also answers the Privacy Policy question "what is kept after deletion" |
| A8 | OAuth (stretch): `OAuthIdentity` rows, unique per provider and provider user id. The Prisma enum is `google`, `forty_two` (an enum value cannot start with a digit); the URL keeps `/auth/oauth/42/...` | Linking several providers to one account
| A9 | Contacts are one-way: adding someone creates one row (`userId` → `contactId`), no request or accept step | The API has `POST /contacts {userId}` and no accept route. The module only needs "contacts with online status"
| A10 | User search for contacts matches an exact email or a name prefix, at least 3 characters, 20 results at most, and never returns admins, suspended or deleted users, or yourself | Stops anyone from listing every user of the platform
| A11 | Presence (online or offline) lives only in Redis. `User.lastSeenAt` is written when the last socket of a user disconnects | Online state changes every second; the database only needs "last seen" for the admin list
| A12 | Password policy: 15 to 128 characters, counted as characters (an emoji is one), any characters including spaces, no "digit, upper and lower case" rules, Unicode-normalized (NFKC), and not one of the common passwords of that length (a local list from SecLists). Checked at sign-up and reset, not at sign-in | NIST SP 800-63B and OWASP: length makes a password strong, composition rules push people to `Password1!`, and the blocklist stops the lazy 15-character ones (`123456789012345`). Replaces the prototype's 12 characters plus composition
| A13 | Passwords are hashed with argon2id at OWASP's 19 MiB, 2 passes, 1 thread setting (about 22 ms). A sign-in re-hashes an old hash when the setting changes. An unknown email still runs one dummy verify | Equal to OWASP's other settings in strength with the least memory, on a server shared with Postgres and the AI models; the dummy verify keeps response times the same
| A14 | Sign-up never reveals whether an email has an account: `POST /auth/register` always answers 202 with no session, and the email says what happened (a verification link, or "you already have an account" to the owner of a verified address). "Resend the link" is public and always answers 202 | OWASP account enumeration. Replaces the planned `409 EMAIL_TAKEN`
| A15 | The verification link signs the user in. Signing in with a password needs a verified email (`403 EMAIL_NOT_VERIFIED`, with a "resend" option) | Otherwise someone could create an account on another person's address and use it before the owner ever clicks (account pre-hijacking). Changes "signing in works before verification" in features.md
| A16 | Signing up again with an address that is not verified yet replaces the name and password and sends a new link; only the newest link works. Verification links last 24 hours, password-reset links 1 hour. The token is after `#` in the link and is posted by the page | Whoever finally clicks owns the address and knows the latest password; the fragment never reaches a server log or a `Referer` header
| A17 | Sign-in answers the same `401 INVALID_CREDENTIALS`, in the same time, for a wrong password, an unknown email and an account without a password. `ACCOUNT_SUSPENDED` and `EMAIL_NOT_VERIFIED` (403) are shown only after a correct password | Only the password's owner learns the account's state
| A18 | Five failed sign-ins on one email pause sign-in for that email for 15 minutes (`429 TOO_MANY_ATTEMPTS` with `Retry-After`), even with the right password; a success clears the count. Failures are not counted per IP | A school signs in from one IP at exam start; its typos must not lock everyone out. Guessing one account is stopped per email, and password spraying finds nothing because common passwords are refused (A12). Request floods are Nginx's job
| A19 | Sessions end after 8 hours without a request and 24 hours after sign-in at most; "remember me" makes both 30 days. Every sign-in gets a new session id | OWASP: an idle and an absolute limit; a new id defeats session fixation
| A20 | The three 401 codes: `UNAUTHENTICATED` (no cookie), `SESSION_EXPIRED` (a cookie without a live session), `SESSION_REVOKED` (the user was suspended or deleted; the session is ended) | The web app shows the "session expired" page only when a session really expired
| A21 | Right after the first sign-up (email or OAuth) the user chooses teacher or student, once (`POST /auth/onboarding`, then `409 ALREADY_ONBOARDED`); teachers then set up or join an organization (US-05). A sign-up from an organization invitation becomes a teacher, one from an exam link a student, without the choice. Any page sends a user who has not chosen back to that step. Extends A3 | Every new account needs a role before it can do anything useful; until the choice it is a student and can only do student things
| A22 | Sign-up emails contain no text the visitor typed (not even the name), and one address receives at most 5 of them per hour; extra ones are skipped silently | Sign-up is public: otherwise anyone could make our server deliver their words to any inbox, or flood it
| A23 | The name is trimmed, 1 to 100 characters. Accepting the Terms of Service is required by the API, not only by the checkbox | US-43 legal acceptance must be enforced by the backend
| A24 | Forgot password always answers 202. An account with a password gets a reset link (1 hour, one use); an account without one (Google or 42) gets "this account has no password"; an unknown email gets nothing. A reset signs out every session, clears the sign-in pause for that email (A18), marks the email verified, and emails "your password was changed". It does not sign in: the user signs in with the new password | OWASP Forgot Password: no account enumeration, a locked-out user can recover, a reset nobody asked for is noticed, and signing in stays one single path. Clicking the link proves the address, like the verification link
| A25 | The profile (US-03) changes the **name and the avatar only**. The email and the role are read-only, like on the prototype's role field; `PATCH /users/me` refuses any other field (422). Password change, OAuth linking and the sessions list are later | An email change needs a confirmation link to the new address, an alert to the old one and a migration; not worth it for the MVP (decided 2026-11-13)
| A26 | `PUT /users/me/avatar {fileId}` takes a file the user uploaded with purpose `avatar` (else 422 on `fileId`). The user row switches first, then the previous avatar file is deleted; if that delete fails the change stands and a warning is logged. `DELETE /users/me/avatar` does the same with no new file. Every `CurrentUser` carries `avatarUrl`, a signed link (F5) or null | `Restrict` refuses deleting a file still pointed to (F2); an old avatar has no other use; the worst case is a harmless orphan file, never a broken avatar

## Organizations (Member 1)

| ID | Decision | Why |
| --- | --- | --- |
| O1 | An organization has exactly one Owner. Enforced by a partial unique index on memberships where `role = 'owner'`, and by the service, which transfers ownership in one transaction | "Transfer ownership atomically" can never leave zero or two owners
| O2 | Teacher invitations (`OrganizationInvitation`): any email, 7-day expiry, always join as `member`, token stored hashed, one row per organization and email (re-inviting renews it). Accepting needs a verified email and a teacher account; someone who signs up from the invitation is onboarded as a teacher | Matches US-05 and the prototype's "invite pending" and "invite expired" states
| O3 | Deleting an organization is a soft delete (`deletedAt`). It is refused while one of its exams is Published, Open, Closed or In review. The same transaction removes its memberships and pending invitations; its exams are kept and there is no recovery period (the prototype's "14 days" is not built). Afterwards it disappears for teachers, but students keep their published results | The specification allows deletion while results are published; students must not lose their grades |
| O4 | Removing a member is refused (409) while they own an exam that is Published, Open, Closed or In review, the same rule as deleting the organization. Otherwise they lose access at once and their questions and exams stay in the organization, read-only, still owned by them (the prototype's "their exams transfer to you" is not built) | Removing a teacher must not orphan a running exam |
| O5 | Organizations are active as soon as they are created. The prototype's "Pending" organization state is not built | No document defines it
| O6 | Transferring ownership is the only role change: in one transaction the Owner becomes `member` (first) and the chosen member becomes `owner` (second, or the one-owner index of O1 refuses it). `PATCH /organizations/{id}/members/{membershipId}` is removed; the members page's role menu calls `POST /transfer-ownership` after a warning | With exactly one Owner (O1), making someone Owner always demotes the current one: one route for one action (decided 2026-11-18)
| O7 | A teacher may belong to several organizations and create several. Until the organization switcher exists (W1), the web app works in the first organization of `GET /auth/session` (sorted by name) | The schema and the session already allow a list; restricting it would be a rule nobody asked for
| O8 | Only the name can be edited for now: trimmed, 3 to 100 characters. The prototype's short code, description and exam defaults are not built until the exams team defines `settings` keys | No document defines any `settings` key
| O9 | Joining is by the emailed link only (no typed invite code). The link is `/organization-invite#token=…` and the page posts the token in the body. Only a signed-in account whose email is the invited email may accept (others get `404`), and the email must be verified (`403 EMAIL_NOT_VERIFIED`). A student or admin account gets `403 TEACHER_ACCOUNT_REQUIRED`; an account that has not chosen its role yet becomes a teacher in the same transaction (A21). An expired link gets `409 INVITATION_EXPIRED`. Accepting uses a compare-and-set on `status = pending`, so two clicks create one membership | A short code could be guessed; a forwarded link is useless to anyone else; the token never reaches a log (A16); the invitee signs up the normal way, so the sign-up form and contract do not change
| O10 | The Owner cannot be removed (`409 OWNER_CANNOT_BE_REMOVED`); they transfer ownership first. A Member leaving on their own is later | No story covers leaving; an organization must never be left without an Owner
| O11 | "Resend" is inviting the same address again (O2 renews the row: new link, new 7 days, the old link stops working). "Revoke" is `DELETE /organizations/{id}/member-invitations/{invitationId}`, which sets `revoked` | The prototype's members page has both; resend needs no new route
| O12 | The members table shows Teacher, Role, Joined and State (Active, Invite pending, Invite expired). The prototype's "Exams" count is not shown | It needs the exams module's data; no made-up numbers (same reason as W1)
| O13 | One invitation request holds 1 to 20 addresses, trimmed, lower-cased and de-duplicated. Addresses that already belong to a member are returned in `alreadyMembers` and get no email. Student or admin addresses are invited anyway and stopped at accept (O9) | Refusing a whole list for one address would be annoying; the accept step is where the account is known
| O14 | Organization notifications (the person who acted gets a toast only): `organization.invited` (category `invite`) to an existing account of an invited address; `organization.member_added` to the Owner; `organization.invitation_revoked` to an existing account whose invitation is revoked; `organization.member_removed` to the removed teacher; `organization.ownership_transferred` to the old and new Owner; `organization.updated` and `organization.deleted` to every other member; `organization.suspended`, `organization.restored` and `organization.deleted` (by an admin) to every member. All other categories are `update` | "Every change that concerns someone notifies them" (US-41), without notifying people about their own action (decided 2026-11-16)

## Exam invitations and joining (Member 1)

| ID | Decision | Why |
| --- | --- | --- |
| I1 | One `ExamInvitation` table holds both email invitations and open-link joins (`source` = `email` or `link`), unique per exam and email | The teacher sees everyone in one list (US-10)
| I2 | Invitation statuses: `invited`, `opened`, `pending_approval`, `joined`, `denied`, `revoked`. Approving sets `joined` and `approvedAt`. "Started" is not a status: Invitations sets `startedAt` when it receives the `attempt.started` event | Starting belongs to the attempt (Member 2); the invitation only records when it happened
| I3 | Every exam has one link, `/exam/<code>`, for invited students and open-link students alike. `Exam.code` is created at publish by the Exams module. `ExamJoinLink` holds only the open-link policy: enabled, approval required, capacity | US-19 ("publish and get its link") is Member 2's; the open link (US-08) is Member 1's |
| I4 | Invitation emails link to `/exam/<code>?i=<invitationId>`. Opening that page sets `openedAt`. Joining an invite-only exam needs a signed-in, verified account whose email matches the invitation | Tracks "opened" without a per-invitation secret; the verified email is the proof of identity
| I5 | Revoking is refused (409) after the student has started. Joining is refused after the window closes, when revoked or denied, or when the open link's capacity is reached | Matches US-10 and "a link stops working after the exam window closes"

## Notifications and files (Member 1)

| ID | Decision | Why |
| --- | --- | --- |
| N1 | A notification has a `category` enum for the icon and colour (`invite`, `alert`, `update`, `result`, `message`, as in the prototype), a free `type` string for the exact event (`exam.published`, `organization.member_added`), a title, a body, a `payload` (jsonb), a `targetUrl` and `readAt` | New event types do not need a migration; the screen only needs the category
| N2 | Read notifications older than 90 days are deleted by a daily job. Unread ones are kept | Keeps the table small without losing anything the user has not seen
| N3 | `notify(...)` is called inside the same transaction as the change, and the socket push happens after the commit | No notification for a change that was rolled back
| F1 | Every file has an owner and a `purpose`: `avatar`, `question_image`, `import_file`, or `export` (results files, see G6). The disk path is in `storageKey` and is never sent by the API | The purpose decides who may upload it and what size and type are allowed
| F2 | A file is deleted only when nothing references it, enforced by `Restrict` foreign keys (C9). Removing an avatar first unlinks it, then deletes the file | Same rule in the API and in the database
| F3 | Upload rules per purpose (`UploadRules` in contracts): avatar and question image png/jpg/jpeg/webp up to 2 MB and 5 MB, import file docx/csv up to 10 MB; nothing above 10 MB. Students and admins upload avatars only, teachers all three; `export` is never uploaded. PDF is not accepted yet: the importer reads docx and csv (ask Member 3) | The purpose decides the type, size and who (F1); the web app checks the same table before sending
| F4 | The content must match the extension: magic bytes (file-type) for images and docx, valid UTF-8 text without NUL bytes for csv; the browser's type and the file name are never trusted. Images are decoded with sharp (40 megapixels at most), turned upright from EXIF, resized (avatar 512×512 cover, at least 256 px; question image at most 2000 px) and re-encoded to WebP, which drops all metadata | OWASP File Upload: allow-list, signature check, rewrite images. Removes GPS data from photos and polyglot files
| F5 | Only the owner reads a file's details or deletes it; anyone else, or a malformed id, gets 404. The bytes are served by `GET /files/{id}/content?exp&sig`, a public route whose HMAC-SHA256 signature (`FILE_URL_SECRET`) is the permission, valid 10 to 20 minutes (expiry rounded to 10-minute steps so the browser can cache). The module that shows a file decides who may see it and calls `getDownloadUrl(fileId)` | The files module cannot know exam or contact rules (C7); signed links work in `<img src>` and expire when leaked. Replaces the planned `getDownloadUrl(fileId, userId)`
| F6 | Bytes are stored under `UPLOADS_DIR` (the `uploads` volume) as `<purpose>/<yyyy>/<mm>/<uuid>.<ext>`, written to a temporary file and renamed, readable by the API only. Upload: bytes first, then the row (the bytes are removed if the row fails). Delete: the row first, then the bytes. Files uploaded but never linked stay until a clean-up job exists (with B7) | A crash never leaves a row without its file; a leftover file is harmless
| N4 | `notify(tx, input)` stores the rows in the caller's transaction and **returns `send()`**, which the caller runs after its transaction commits to push them live. With `tx = null` it stores and pushes at once. A bad input (empty title, a `targetUrl` that is not a path inside the app) is a bug and throws | Prisma has no after-commit hook (N3). Forgetting `send()` only loses the toast: the notification is still in the center. Changes the signature in architecture.md; every caller is told
| N5 | The center lists my notifications newest first in cursor pages of 20 (at most 50) on `(createdAt, id)`, with the tabs all, unread, alerts, updates. Marking one read is idempotent; "mark all read" only marks what existed when the user clicked | Notifications keep arriving: an offset would repeat or skip rows; a click must not hide one that arrived meanwhile
| N6 | The live push is a Socket.IO gateway in `notifications`. A socket is accepted with the AuthGuard's rules (an exact `Origin` against cross-site WebSocket hijacking, a live session, an active user), reading the session on the handshake only; it joins `user:<id>` and `session:<sid>`. Clients send nothing (16 KB limit, 10 sockets per user). Sockets close on sign-out, on a new sign-in, on "sign out everywhere", and on a 5-minute re-check | OWASP WebSocket Security: validate the Origin, close connections when the session ends, limit sizes. Reading the session on every long-poll would keep a rolling session alive forever

## Account and notification pages (Member 1)

| ID | Decision | Why |
| --- | --- | --- |
| W1 | **Proposed — confirm with Member 4.** The signed-in shells follow the design (sidebar for teachers and admins, top bar and bottom bar for students, compact sidebar, account menu, bell) **without** the parts that need data nobody serves yet: organization switcher, "Live now" card, item counts, Ctrl K search. The shells are Member 4's to own and extend | Showing made-up numbers would mislead users; the shell was needed for the profile and notification pages |
| W2 | Every menu item of the design is shown. A page that isn't built yet opens a "coming soon" page naming its owner; the owner adds its path to `BUILT_PATHS` in `routes.tsx` and the placeholder disappears | The navigation is complete from day one and each member sees where their page goes |
| W3 | The profile page: the name can be changed; the email and the role are shown read-only (A25). A "Sign-in methods" panel offers **Change password** through the reset email (`/forgot-password`, email filled in) and shows Google and 42 as not available yet. No list of sessions and no student ID | There is no signed-in password route, no sessions API, and no student ID in the data model |
| W4 | `/notifications` is the notification center for every role, students included | One screen, the same rules for everyone |
| W5 | Toasts: at most 3 at once, 5 seconds (8 for warnings and errors), paused while hovered or focused, announced to screen readers. Each live notification shows a toast in every open tab | Readable (WCAG 2.2.1) without piling up |
| W6 | A change users make to their **own** profile (name, avatar) shows a toast only, no notification | They made the action themselves; a notification would tell them nothing new |
| W7 | **Proposed — confirm with Member 4.** The teacher sidebar always shows the **Organization** group, with what the teacher can use in the organization they work in (the first of the session, O7): no organization → **Set up organization** (`/teacher/onboarding`); Member → **Members**; Owner → **Members** and **Settings**. Replaces "Owners only" for the whole group | A teacher who left onboarding had no way back to it, and Members could not find the members list they are allowed to read. A Member does not get Settings, which would only say "you can't" |

## Questions, exams and attempts (Member 2)

| ID | Decision | Why |
| --- | --- | --- |
| E1 | **Exam content is frozen at publish.** Each `ExamQuestion` keeps a copy of the question (text, options, answer key, reference answer, points, image) taken when the exam is published. Attempts, grading and results read that copy | Teachers can keep editing their question bank without changing a published or graded exam, and results show students exactly what they saw. One copy per exam, not one per student |
| E2 | After publish, the exam's settings and question list cannot change (409). The only change allowed is an answer-key correction during grading (G4) | Every student takes the same exam |
| E3 | Options are stored as jsonb `[{ id, text }]` with stable option ids; the key is `correctOptionIds text[]`; a student's choice is `selectedOptionIds text[]` | Options are always loaded with their question. Analytics still counts choices with `unnest` |
| E4 | Tags are a `text[]` with a GIN index | Free text per teacher; filters use `tags @> '{x}'` |
| E5 | Partial credit is a boolean on each `qcm_multiple` question | The specification says partial credit "can be turned on" without saying where; per question is the most flexible |
| E6 | Question pool: `Exam.drawCount` (optional). Each student gets that many random questions from the exam's selection | The simplest rule that meets "question pool" |
| E7 | One attempt per student per exam (unique exam and student). No retakes | Nothing in the stories or routes asks for retakes |
| E8 | An attempt row is created by `POST /exams/{id}/attempts/prepare` with status `invited`. It becomes `ready` when every check passes | Students who never open the lobby have only an invitation row |
| E9 | Autosave keeps only the newest version of each answer (`version` number); older versions are refused | Matches `answer:save`; the history is not needed |
| E10 | Time window: `windowStartsAt` and `windowEndsAt` are when a student may **start**. Each attempt ends at `startedAt + duration + extra time`, even when that is after `windowEndsAt`. On-site exams have a fixed start: `windowEndsAt = windowStartsAt + lateJoinMinutes` (default 15) | One model for remote and on-site exams; a late student on-site still has a defined rule |
| E11 | The timer keeps running while an attempt is Disconnected or Locked. The teacher can add time | The server timer is the only clock (US-26) || E12 | Results visibility (per exam): `score_only` or `score_and_corrections`. Nothing is visible before results are published | The specification says "corrections if the teacher allows it" without values |
| E13 | Questions and exams are archived (`archivedAt`), not deleted. A hard delete is only possible for a Draft exam without attempts, or a question used by no exam | Exam history stays complete |
| E14 | `Exam.group` is an optional free-text field (for example "BIO 214 · Section A"), used by the analytics "group" filter | Analytics filters by group, but no Group entity exists; a text field is enough for the MVP |

## Grading and results (Member 3)

| ID | Decision | Why |
| --- | --- | --- |
| G1 | One `AnswerGrade` per answer, with copies of exam, attempt and question ids (C8). It holds the automatic score, the AI suggestion (`aiStatus`, score, reason, confidence), and the final score with who confirmed it and when | Grading owns scores; ExamSessions owns answers (already in the specification) | 
| G2 | The total score is computed live by Grading until results are published. Publishing writes one `AttemptResult` per attempt (total, maximum, penalty, final score, cancelled), which never changes afterwards | "Freeze/publish results": published grades must not move | 
| G3 | Grading history (who changed a score, when) comes from the audit log, not a separate table | One history mechanism for the whole platform |
| G4 | An answer-key correction calls the Questions service (bank) and the Exams service (frozen copy, E1), then regrades. Grading never writes Member 2's tables itself | `PATCH /questions/{id}/answer-key` is in Grading but changes Member 2's data |
| G5 | Similarity pairs are stored once per pair of answers, with a status `open`, `dismissed` or `escalated` | Matches US-36 dismiss and escalate | 
| G6 | Exports run as jobs. The output is a `File` with purpose `export`, owned by the person who asked, deleted after 24 hours | Reuses the files module for storage and short-lived download links | 

## Integrity and location (Member 4)

| ID | Decision | Why |
| --- | --- | --- |
| S1 | Security level and violation rule live in `IntegrityPolicy` (one per exam, owned by Integrity), not on `Exam`. No row means Standard and Warn only | The route `PUT /exams/{id}/integrity-policy` is Member 4's, and one table has one owner. This settles the contradiction in the old table list || S2 | Integrity events carry a `clientEventId`, unique per attempt, plus the client time and the server time | Batches over HTTP can be retried without counting a violation twice |
| S3 | Blocked-action codes besides those named in the specification: `CUT_ATTEMPT`, `CONTEXT_MENU`, `SELECT_ATTEMPT`, `PRINT_ATTEMPT` | The specification says "and the other blocked actions" without names |
| S4 | An integrity penalty is a number of points (`penaltyPoints`) subtracted from the total score; Cancel gives the attempt no score | The specification names Penalty without a unit; points are what teachers grade in |
| S5 | `IntegrityCase` rows are created when a similarity pair is escalated or by the teacher. The exam owner can escalate a case to the admin (`escalatedToAdminAt`); `/admin/integrity-cases` lists those | The specification has an admin queue of "escalated cases" without saying who escalates |
| S6 | Room codes are computed from a secret stored on `LocationRule` and the current minute (like a two-factor app); nothing is written every 60 seconds | The code rotates without database writes, and every API instance computes the same code |
| S7 | One `LocationCheck` row per check (initial, every 5-minute recheck, manual admit) with result, distance and accuracy, never coordinates | Required by the privacy rule; about 12 rows per student per hour |
| S8 | The audit log records every create, update and delete **except** high-frequency writes that already have their own log: autosaves, heartbeats, integrity events, location checks | "Every write creates an audit entry" would otherwise mean thousands of rows per exam |
| S9 | The audit log is append-only: the audit service has no update or delete method | "Immutable audit log" |

## Status transitions

The exam, attempt and invitation state machines, with who triggers each transition, are in
[database.md](database.md#lifecycles). Two choices made there:

| ID | Decision | Why |
| --- | --- | --- |
| L1 | A server job moves an exam from Published to Open at `windowStartsAt`. After `windowEndsAt` nobody can start; the exam becomes Closed when its last attempt is submitted. `POST /exams/{id}/live-session` opens the teacher's monitor; it does not change the exam status | "Open: students can start inside the time window" is about time, not about a button |
| L2 | Grading moves the exam from Closed to In review once every submitted attempt has its automatic scores, and to Results published when the teacher publishes | Exams owns the status; Grading asks for the change through the Exams service |

## Module interfaces

The list of service methods and events is in [architecture.md](architecture.md#module-interfaces).

| ID | Decision | Why |
| --- | --- | --- |
| M1 | Each owner pushes their exported service with the agreed method signatures, with stub bodies where needed, within a day of the schema being merged | Everyone can code against the others' modules before they are finished
| M2 | Service methods that write take an optional transaction client `tx`, return plain objects (never Prisma models with relations), and throw Nest HTTP exceptions | A caller can put its write, the audit entry and the notification in one transaction; no module depends on another's tables |
| M3 | Domain events use `@nestjs/event-emitter` in-process, emitted after the commit; slow or retryable work goes on the Redis queue from the listener. Payload types in `apps/api/src/common/events.ts` | Simple, no extra infrastructure, and a rolled-back change never triggers a listener |
| M4 | Invitations, Location and Integrity react to `attempt.started` and `attempt.submitted` events instead of ExamSessions calling each of them | ExamSessions does not need to know who cares about a start or a submit |
| M5 | ExamSessions and Integrity are the only pair of modules allowed to call each other (`forwardRef`) | Gates and commands go one way, policy and alert counts the other; any other cycle is a design smell |
| M6 | **Proposed — confirm with Member 2 and Member 4.** `organizations` calls `ExamsService.countActive` (O3, O4), so `exams` does not import `organizations`. Exam routes get organization membership and "is it active" from the organization guard in `access-control`, and `AccessControlModule` is `@Global()` so feature modules use its guards without importing it | Otherwise `exams → organizations → exams` is a cycle, which M5 forbids
## Cross-cutting backend (proposed by Member 1, confirm with Member 4)

Built with the authentication slice (US-01, US-02) because it could not work without them. They sit
in Member 4's area (`apps/api/src/common/`, `access-control`, infrastructure), so each one needs
Member 4's agreement in review.

| ID | Decision | Why |
| --- | --- | --- |
| B1 | **Proposed — confirm with Member 4.** Every error is `{ code, message }`, plus `fieldErrors` (field path → messages) on a 422. Expected errors are thrown as `AppError(status, code, message)`; a body that fails its DTO answers `422 VALIDATION_FAILED`; anything unexpected answers `500 INTERNAL_ERROR` with no detail, and the stack goes to the log. The codes are listed in `packages/contracts/src/errors.ts` (`ErrorCode`), and `AppError` accepts only those | The contract's `Error` and `ValidationError` schemas; the web app switches on stable codes, never on messages
| B2 | **Proposed — confirm with Member 4.** One global `AuthGuard` (`APP_GUARD`): every HTTP route needs a signed-in, active, not deleted user unless it is marked `@Public()`. It stores the user's profile in `req.auth` for role and ownership guards, and `@CurrentUser()` returns `{ userId }`. Replaces "each controller applies AuthGuard" | Default-deny: a forgotten decorator gives a visible 401, not a route open to everyone. One user lookup per request
| B3 | **Proposed — confirm with Member 4.** CSRF: a POST, PUT, PATCH or DELETE whose `Origin` header is present and is not `APP_URL` answers `403 ORIGIN_NOT_ALLOWED`; cookies are `SameSite=Lax`; a GET never changes data | OWASP: SameSite alone is not enough. No token to manage in the web app
| B4 | **Proposed — confirm with Member 4.** Every API answer has `Cache-Control: no-store` unless a route sets its own | After sign-out, the browser's back button cannot show the previous user's data
| B5 | **Proposed — confirm with Member 4.** One global Redis client (`REDIS_CLIENT`, the `redis` package, which `connect-redis` requires). The API trusts one proxy (`trust proxy = 1`) and is reachable only through Nginx | Sessions, counters and later live state share a connection; the client IP and HTTPS flag come from Nginx
| B6 | **Proposed — confirm with Member 4.** `apps/api` imports only types from `@evalune/contracts`; a value it needs (like `PasswordPolicy`) is copied and checked against the contract at compile time | The package is TypeScript source that Node cannot load at runtime. Compiling it to JavaScript would remove the copies
| B7 | **Proposed — confirm with the team.** Emails are sent directly by `MailService.send()` for now. The queue library is chosen with Members 2 and 3 when the first real job needs it; only `send()` changes then | Avoids choosing everyone's queue from an authentication pull request
| B8 | **Proposed — confirm with Member 4.** Nginx's limit of 20 requests per second per IP on `/api` (burst 40) should be raised or set per route before the first real exam | A whole school behind one IP loading an exam at once could exceed it
| B9 | **Proposed — confirm with Member 4.** Raise Nginx `client_max_body_size` from `10m` to `11m` | A 10 MB import file plus the multipart headers is just over 10 MiB; Nginx answers its own HTML 413 instead of our `FILE_TOO_LARGE`
| B10 | **Proposed — confirm with Members 4 and 2.** The `AuthGuard` returns `false` for non-HTTP contexts, so the exam gateway's message handlers need it to support `ws` (or their own guard). The handshake rules are plain functions in `notifications/realtime/socket-auth.ts` (`isAllowedOrigin`, `onHandshakeOnly`, `refuse`), ready to move to `access-control` | One set of authentication rules for HTTP and sockets

## What this changes in the backlog

- **Member 1:** Redis session index per user (A1); onboarding sets the role once (A3); one-way contacts
  and limited search (A9, A10); one-owner index and atomic transfer (O1); soft delete of organizations
  and the "member owns an active exam" check (O3, O4); invitation statuses and the `?i=` link (I2, I4);
  notification retention job (N2).
- **Member 2:** freeze questions at publish and lock the exam afterwards (E1, E2); `drawCount`,
  `lateJoinMinutes`, `group`, results visibility (E6, E10, E12, E14); open and close jobs (L1); a
  service method so Grading can change the status (L2) and correct a frozen key (G4).
- **Member 3:** `AttemptResult` written at publication (G2); `AnswerGrade` filled from the
  `attempt.submitted` payload (G1); exports stored as files (G6).
- **Member 4:** `IntegrityPolicy` instead of exam columns (S1); `clientEventId` (S2); room-code
  secret (S6); audit exclusions (S8); admin escalation (S5).
