# Database

PostgreSQL accessed only through Prisma from `apps/api`. The schema lives in one file:
`apps/api/prisma/schema.prisma`, split into one section per member.

## Rules

- **Every schema change ships with a Prisma migration** (`pnpm --filter @evalune/api prisma:migrate --name <change>`), committed in the same PR. The API container applies committed migrations on start (`prisma migrate deploy`).
- Add tables only in **your own section** of `schema.prisma`. Members 1 and 2 own the schema: they design the data model and review every table change.
- A module reads and writes **only its own tables**. Other modules go through its exported service ([architecture.md](architecture.md#module-boundaries)).
- IDs are UUIDs. Human-facing codes (exam link codes, room codes) are separate short strings.
- Timestamps are stored and returned as UTC (ISO 8601 in the API).
- Multi-record changes run in a Prisma transaction.
- Every write creates an audit entry (format defined by Member 4).
- Privacy: passwords are stored hashed; for location checks store **only the result and the distance**, never coordinates; never store raw storage paths in API responses.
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
| `Attempt` | One student's try: status, start, submit, score, decision | Exam, User | `exam-sessions` | Member 2 |
| `AttemptQuestion` | Questions and order this student got | Attempt, Question | `exam-sessions` | Member 2 |
| `Answer` | Answer, score, AI suggestion, final score | Attempt, Question | `exam-sessions` (answer) / `grading` (scores) | Member 2 / Member 3 |
| `ImportJob` | Uploaded file, status, parsed questions | Exam, File | `import` | Member 3 |
| `LocationRule` | Map center and radius, allowed IP range, room code on/off | Exam | `location` | Member 4 |
| `LocationCheck` | Method, passed or not, distance, time | Attempt | `location` | Member 4 |
| `IntegrityEvent` | Event name, severity, time, details | Attempt | `integrity` | Member 4 |

`Answer` mixes data from two owners. The `schema.prisma` sections put "grades, AI suggestions" under
Member 3, so Members 2 and 3 must agree before the first migration whether scores stay on `Answer` or
move to a Member 3 table (see [README.md §Open issues](README.md#open-issues)).

## Data implied by the API but not yet modelled

The route inventory ([api/openapi.yaml](api/openapi.yaml)) needs data the specification's table list
does not name. The owner designs these when implementing the slice; do not add columns nobody needs.

| Need | Implied by | Owner |
| --- | --- | --- |
| Auth sessions (revocable, listable by admin) | `auth/logout`, `admin/sessions` | Member 1 (Member 4 reads via service) |
| OAuth identities (Google, 42) linked to a user | `auth/oauth/*` | Member 1 |
| Email-verification and password-reset tokens | `auth/email-verification/*`, `auth/password/*` | Member 1 |
| Organization (teacher) invitations | `organizations/{id}/member-invitations` | Member 1 |
| User / organization suspension state | `admin/users/{id}/suspend`, `admin/organizations/{id}/suspend` | Member 1 domain, Member 4 admin |
| Audit log (immutable) | "Every write creates an audit entry", `admin/audit-events` | Member 4 |
| Exam open-link policy (approval, capacity) | `exams/{id}/join-link` | Member 1 |
| Import preview rows with OK / Check / Error | `imports/{id}/questions` | Member 3 |
| Similarity pairs (dismissed / escalated) | `similarity-pairs/*` | Member 3 |
| Export jobs | `exams/{id}/exports`, `exports/{id}` | Member 3 |
| Integrity decision (accept / penalty / cancel + comment) | `attempts/{id}/integrity-decision` | Member 4 |
| System-check results | `attempts/{id}/system-checks` | Member 4 |
| Integrity policy (security level, violation rule) | `exams/{id}/integrity-policy` | Member 4 |
| Platform settings | `admin/settings` | Member 4 |

## Enumerations

Shared enums live in `packages/contracts` so web and api agree. Values from the specification:

| Enum | Values |
| --- | --- |
| Platform role | `admin`, `teacher`, `student` |
| Membership role | `owner`, `member` |
| Exam type | `remote`, `on_site` |
| Exam status | Draft, Published, Open, Closed, In review, Results published ([project-overview.md](project-overview.md#exam-status)) |
| Attempt status | Invited, Ready, In progress, Disconnected, Locked, Submitted, Flagged, Graded ([project-overview.md](project-overview.md#attempt-status-one-students-try)) |
| Question type | `qcm_single`, `qcm_multiple`, `short` |
| Difficulty | `easy`, `medium`, `hard` |
| Import row status | OK, Check, Error |
| Security level | Standard, Strict, Maximum |
| Violation rule | Warn only, Lock after N, Auto-submit after N |
| Invitation mode | Invite-only (default), Open link (optional approval) |
| Location method | Map area, School network, Room code |
| Integrity event | `FULLSCREEN_EXIT`, `TAB_HIDDEN`, `WINDOW_BLUR`, `COPY_ATTEMPT`, `PASTE_ATTEMPT`, …, `SHORTCUT_BLOCKED`, `SECOND_SCREEN`, `WINDOW_TOO_SMALL`, `SECOND_SESSION`, `DISCONNECTED`, `RECONNECTED`, `OUT_OF_AREA`, `SIMILAR_ANSWERS` |
| Integrity decision | Accept, Penalty, Cancel |
| OAuth provider | `google`, `42` |

The exact identifier spelling (for example `in_review`) is fixed by Members 1 and 2 in the Prisma
conventions and then mirrored in `packages/contracts`.
