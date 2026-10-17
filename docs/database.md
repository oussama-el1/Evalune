# Database

The database is PostgreSQL. Only `apps/api` accesses it, and only through Prisma. The schema lives in
one file, `apps/api/prisma/schema.prisma`, with one section per member.

## Rules

- Add tables only in your own section of `schema.prisma`. Members 1 and 2 own the schema: they design
  the data model and review every table change.
- A module reads and writes only its own tables. Other modules go through its exported service (see
  [architecture.md](architecture.md#module-boundaries)).
- Every write creates an audit entry.
- Passwords are stored hashed.
- For location checks, store only the result and the distance, never the coordinates.
- API responses never contain raw file storage paths.
- Seed and test data are fake (see `packages/test-utils`). Never put real user data in seeds.

## Tables in the specification

| Table | Holds | Linked to | Owning module | Owner |
| --- | --- | --- | --- | --- |
| `User` | Email, password hash, name, avatar, role | Membership, Contact, Attempt | `users` / `auth` | Member 1 |
| `Organization` | Name, settings | Membership, Exam | `organizations` | Member 1 |
| `Membership` | A teacher in an organization (Owner or Member) | User, Organization | `organizations` | Member 1 |
| `Contact` | Two users who added each other | User | `users` | Member 1 |
| `Invitation` | Email or open link, status, approved or not | Exam, User | `invitations` | Member 1 |
| `Notification` | Message, read or not | User | `notifications` | Member 1 |
| `File` | Name, type, size, owner, path | User | `files` | Member 1 |
| `Question` | Type, text, options, key or reference, points, tags, difficulty | Exam, File | `questions` | Member 2 |
| `Exam` | Title, type (remote / on-site), window, duration, pool, shuffle, security level, rule, status | Organization, Question, LocationRule | `exams` | Member 2 |
| `Attempt` | One student's try: status, start and submit times | Exam, User | `exam-sessions` | Member 2 |
| `AttemptQuestion` | Questions and order this student got | Attempt, Question | `exam-sessions` | Member 2 |
| `Answer` | The student's answer (chosen options or text), last saved time | Attempt, Question | `exam-sessions` | Member 2 |
| `AnswerGrade` | Automatic score, AI suggestion (score, reason, confidence), final score, who confirmed it | Answer | `grading` | Member 3 |
| `ImportJob` | Uploaded file, status, parsed questions | Exam, File | `import` | Member 3 |
| `LocationRule` | Map center and radius, allowed IP range, room code on/off | Exam | `location` | Member 4 |
| `LocationCheck` | Method, passed or not, distance, time | Attempt | `location` | Member 4 |
| `IntegrityEvent` | Event name, severity, time, details | Attempt | `integrity` | Member 4 |

Scores live in `AnswerGrade`, not on `Answer`, so that each table has one owning module: the
ExamSessions module writes answers, the Grading module writes scores. An attempt's total score is
computed by the Grading module from its `AnswerGrade` rows. The integrity decision on an attempt is
stored by the Integrity module (see the table below).

## Data needed by the API but not modelled yet

Some routes in [api/openapi.yaml](api/openapi.yaml) need data that the table list above does not
include. The owner designs these tables when building the feature. Do not add columns that nothing
uses yet.

| Data | Needed by | Owner |
| --- | --- | --- |
| Auth sessions (the admin can list and revoke them) | `auth/logout`, `admin/sessions` | Member 1 (Member 4 reads them through a service) |
| OAuth identities (Google, 42) linked to a user | `auth/oauth/*` | Member 1 |
| Email-verification and password-reset tokens | `auth/email-verification/*`, `auth/password/*` | Member 1 |
| Organization (teacher) invitations | `organizations/{id}/member-invitations` | Member 1 |
| User and organization suspension state | `admin/users/{id}/suspend`, `admin/organizations/{id}/suspend` | Member 1 domain, Member 4 admin |
| Audit log (immutable) | "Every write creates an audit entry", `admin/audit-events` | Member 4 |
| Exam open-link policy (approval, capacity) | `exams/{id}/join-link` | Member 1 |
| Import preview rows (OK, Check, Error) | `imports/{id}/questions` | Member 3 |
| Similarity pairs (dismissed or escalated) | `similarity-pairs/*` | Member 3 |
| Export jobs | `exams/{id}/exports`, `exports/{id}` | Member 3 |
| Integrity decision (accept, penalty or cancel, with a comment) | `attempts/{id}/integrity-decision` | Member 4 |
| System-check results | `attempts/{id}/system-checks` | Member 4 |
| Integrity policy (security level, violation rule) | `exams/{id}/integrity-policy` | Member 4 |
| Platform settings | `admin/settings` | Member 4 |

## Enumerations

Shared enumerations live in `packages/contracts`, so the web app and the API use the same values.
The values come from the specification:

| Enum | Values |
| --- | --- |
| Platform role | `admin`, `teacher`, `student` |
| Membership role | `owner`, `member` |
| Exam type | `remote`, `on_site` |
| Exam status | Draft, Published, Open, Closed, In review, Results published, Cancelled ([project-overview.md](project-overview.md#exam-status)) |
| Attempt status | Invited, Ready, In progress, Disconnected, Locked, Submitted, Flagged, Graded ([project-overview.md](project-overview.md#attempt-status-one-students-try)) |
| Question type | `qcm_single`, `qcm_multiple`, `short` |
| Difficulty | `easy`, `medium`, `hard` |
| Import row status | OK, Check, Error |
| Security level | Standard, Strict, Maximum |
| Violation rule | Warn only, Lock after N, Auto-submit after N |
| Invitation mode | Invite-only (default), Open link (optional approval) |
| Location method | Map area, School network, Room code |
| Integrity event | `FULLSCREEN_EXIT`, `TAB_HIDDEN`, `WINDOW_BLUR`, `COPY_ATTEMPT`, `PASTE_ATTEMPT` and the other blocked actions, `SHORTCUT_BLOCKED`, `SECOND_SCREEN`, `WINDOW_TOO_SMALL`, `SECOND_SESSION`, `DISCONNECTED`, `RECONNECTED`, `OUT_OF_AREA`, `SIMILAR_ANSWERS` |
| Integrity decision | Accept, Penalty, Cancel |
| OAuth provider | `google`, `42` |

Members 1 and 2 fix the exact spelling of each value (for example `in_review`) in the Prisma schema,
and the same spelling is used in `packages/contracts`.
