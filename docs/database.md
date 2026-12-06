# Database

The database is PostgreSQL. Only `apps/api` accesses it, and only through Prisma. The schema lives in
one file, `apps/api/prisma/schema.prisma`, with one section per member. The reasons behind the design
are in [decisions.md](decisions.md); decision ids such as `E1` refer to it.

## Rules

- Add tables only in your own section of `schema.prisma`. Members 1 and 2 own the schema: they design
  the data model and review every table change.
- A module reads and writes only its own tables. Other modules go through its exported service (see
  [architecture.md](architecture.md#module-boundaries)). Foreign keys between modules exist in the
  database, but code never `include`s another module's model (C7).
- Every create, update and delete creates an audit entry, except autosaves, heartbeats, integrity
  events and location checks, which are their own log (S8).
- Passwords and tokens are stored hashed (A4).
- For location checks, store only the result and the distance, never the coordinates.
- API responses never contain raw file storage paths.
- Seed and test data are fake (see `packages/test-utils`). Never put real user data in seeds.

## Conventions

| Topic | Rule |
| --- | --- |
| Primary keys | `id String @id @default(uuid(7)) @db.Uuid` (C1) |
| Time | `@db.Timestamptz(3)`, UTC. `createdAt` everywhere, `updatedAt` on rows that change (C2) |
| Names | Models PascalCase singular, fields camelCase; tables and columns snake_case through `@@map` and `@map` (C3) |
| Enums | Prisma enums, lower snake_case values, same spelling in `packages/contracts` (C4, C5) |
| Points and scores | `Decimal(6,2)` (C6) |
| Delete rules | Cascade for parts, Restrict for history and files, SetNull for "who did it" pointers (C9) |
| jsonb | Only for data read whole and never filtered (C10) |

## Tables

32 tables. "Stories" lists the user stories that need each table.

### Member 1: accounts, organizations, invitations, notifications, files

| Table | Holds | Module | Stories |
| --- | --- | --- | --- |
| `User` | Email (unique, lower-case), password hash, name, avatar file, platform role, onboarded, email verified, status and suspension, last seen, deleted (anonymized; what other tables keep: A34) | `users` / `auth` | US-01–04, US-11 |
| `AuthToken` | Hash of an email-verification or password-reset token, expiry, used time | `auth` | US-01, US-02 |
| `OAuthIdentity` | Provider (`google`, `forty_two`) and provider user id linked to a user (stretch) | `auth` | US-01, US-02 |
| `Organization` | Name, settings (jsonb), status and suspension, soft delete | `organizations` | US-05, US-06 |
| `Membership` | A teacher in an organization, as `owner` or `member`; one owner per organization (O1) | `organizations` | US-05, US-06 |
| `OrganizationInvitation` | Email invited to join an organization as a teacher, token hash, status, expiry. Expiry is checked when read: a `pending` row past `expiresAt` is reported as `expired`, no job rewrites it (O2) | `organizations` | US-05 |
| `Contact` | A contact request (`pending`, one row) or an accepted contact (two `accepted` rows, one per direction) (A27) | `users` | US-04 |
| `ExamJoinLink` | Open-link policy of an exam: enabled, approval required, capacity (I3) | `invitations` | US-08, US-10 |
| `ExamInvitation` | One person invited to, or joining, an exam: email, user, source, status, opened, joined, approved, started, revoked (I1, I2) | `invitations` | US-07–10 |
| `Notification` | Category, type, title, body, payload, target URL, read time | `notifications` | US-41 |
| `File` | Owner, purpose, original name, type, size, storage key (never sent by the API) | `files` | US-42 |

### Member 2: questions, exams, attempts, answers

| Table | Holds | Module | Stories |
| --- | --- | --- | --- |
| `Question` | Organization, owner, type, text, options (jsonb), correct option ids, partial credit, reference answer, grading notes, points, tags, difficulty, image, archived | `questions` | US-16, US-20 |
| `Exam` | Organization, owner, title, group, type, status, link code, time window, duration, late join, shuffle, draw count, results visibility, status times, archived | `exams` | US-17, US-19, US-21 |
| `ExamQuestion` | A question selected in an exam, its position, and its frozen copy taken at publish (E1) | `exams` | US-16, US-17, US-19 |
| `Attempt` | One student's try: status, start, persisted personal deadline (E10), extra time, submit time and reason, lock reason, manual admission | `exam-sessions` | US-21–30, US-33 |
| `AttemptQuestion` | The questions this student got, in their order, with their option order | `exam-sessions` | US-24 |
| `Answer` | The student's answer (chosen options or text), version, last saved time | `exam-sessions` | US-25, US-27, US-29 |

### Member 3: grades, results, exports

| Table | Holds | Module | Stories |
| --- | --- | --- | --- |
| `AnswerGrade` | Automatic score, AI suggestion (status, score, reason, confidence), final score, comment, who confirmed it and when (G1) | `grading` | US-34, US-35 |
| `AttemptResult` | Frozen result at publication: total, maximum, penalty, final score, cancelled (G2) | `grading` | US-38, US-39 |
| `SimilarityPair` | Two answers to the same question that look alike, score, status (G5) | `grading` | US-36 |
| `ExportJob` | Exam, format, filters, status, output file, expiry (G6) | `analytics` | US-40 |

### Member 4: integrity, location, audit, settings

| Table | Holds | Module | Stories |
| --- | --- | --- | --- |
| `IntegrityPolicy` | Security level, violation rule and threshold of an exam (S1) | `integrity` | US-17, US-28 |
| `IntegrityEvent` | Event code, severity, timestamps, details, retry ID and whether the event counted as a violation (S2) | `integrity` | US-28, US-31, US-37 |
| `IntegrityDecision` | Accept, penalty (points) or cancel, comment, who decided (S4) | `integrity` | US-37 |
| `IntegrityCase` | A case to review: source, similarity pair, status, escalated to the admin (S5) | `integrity` | US-36, US-37 |
| `SystemCheck` | Lobby check results of an attempt (browser, fullscreen, screens) and pass or fail | `integrity` | US-22 |
| `LocationRule` | Map center and radius, allowed IP ranges, room code on or off and its secret (S6) | `location` | US-18, US-32 |
| `LocationCheck` | Method, initial or recheck, passed, distance, accuracy, failure reason, time (S7) | `location` | US-23 |
| `AuditEvent` | Actor, action, target, organization, details, IP, time. Append-only (S9) | `access-control` | US-11, US-41 |
| `PlatformSetting` | Key and value (jsonb) of a platform setting (stretch) | `access-control` | none |

For S5, the `manual` source supports optional teacher-created cases beyond the original specification. The first teacher escalation of an existing case sets `IntegrityCase.escalatedToAdminAt` and writes an audit entry in the same transaction. The admin queue reads cases whose timestamp is set. A retry returns the saved timestamp.

### Kept in Redis, not in tables

| Data | Owner | Why not a table |
| --- | --- | --- |
| Auth sessions and the session ids of each user | Member 1 | Read on every request; revoked in bulk (A1) |
| Presence (who is online): a set `presence:<userId>` of that user's socket ids, cleared when the API starts (A31) | Member 1 | Changes every second (A11) |
| Live attempt state: socket id, last heartbeat, connection quality | Members 2 and 4 | Changes every 10 seconds; the status in `Attempt` is the durable part |
| Job queues and timers (auto-submit, open and close exams, emails, AI jobs) | Each job's owner | Redis is the queue |
| AI suggestion queue (US-35, G9): `ai:queue:short-score` (ready list of answer ids), `…:active` (running), `…:delayed` (sorted set by retry time), `ai:job:short-score:<answerId>` (one-hour "already queued" lock), `ai:stream:<answerId>` (a teacher's stream, 2 min), `ai:rate:suggestion:<userId>` (requests this minute) | Member 3 | A job holds only an answer id; `AnswerGrade.aiStatus = pending` is the truth, so pending grades are queued again when the API starts |
| Similarity checks (US-36, G10): `ai:queue:similarity` (+ `…:active`, `…:delayed`; a job is an exam id), `ai:job:similarity:<examId>` (one-hour "already queued" lock), `similarity:check:<examId>` (the last check: `running`, `done` or `failed`, when, why, how many pairs; 30 days) | Member 3 | Losing it loses no pair: pairs are in `similarity_pairs`; the page shows "not checked" and the teacher checks again |
| Rate limits | Member 4 | Short-lived counters |

## Entity relationship diagrams

### Overview

Every table and how they connect. The diagrams below add the main columns per area.

```mermaid
erDiagram
    User ||--o{ Membership : "belongs to"
    Organization ||--o{ Membership : has
    Organization ||--o{ OrganizationInvitation : sends
    User ||--o{ Contact : adds
    User ||--o{ Notification : receives
    User ||--o{ File : owns
    User ||--o{ AuthToken : has
    User ||--o{ OAuthIdentity : "signs in with"
    Organization ||--o{ Question : contains
    Organization ||--o{ Exam : contains
    Exam ||--o{ ExamQuestion : selects
    Question ||--o{ ExamQuestion : "used in"
    Exam ||--o| ExamJoinLink : "open link"
    Exam ||--o{ ExamInvitation : invites
    Exam ||--o{ Attempt : "taken as"
    User ||--o{ Attempt : takes
    Attempt ||--o{ AttemptQuestion : gets
    Attempt ||--o{ Answer : contains
    Answer ||--o| AnswerGrade : "graded by"
    Attempt ||--o| AttemptResult : "result of"
    Answer ||--o{ SimilarityPair : "compared in"
    Exam ||--o{ ExportJob : "exported by"
    Exam ||--o| IntegrityPolicy : "secured by"
    Exam ||--o| LocationRule : "located by"
    Attempt ||--o{ IntegrityEvent : raises
    Attempt ||--o| IntegrityDecision : "decided by"
    Attempt ||--o{ IntegrityCase : "reviewed in"
    Attempt ||--o{ SystemCheck : runs
    Attempt ||--o{ LocationCheck : runs
    User ||--o{ AuditEvent : performs
```

### Accounts, organizations, notifications and files (Member 1)

```mermaid
erDiagram
    User {
        uuid id PK
        text email UK "lower-case"
        text passwordHash "null for OAuth-only"
        text name
        uuid avatarFileId FK "File, Restrict"
        enum role "admin, teacher, student"
        timestamptz onboardedAt
        timestamptz emailVerifiedAt
        enum status "active, suspended"
        timestamptz lastSeenAt
        timestamptz deletedAt "anonymized"
    }
    AuthToken {
        uuid id PK
        uuid userId FK
        enum type "email_verification, password_reset"
        text tokenHash UK
        timestamptz expiresAt
        timestamptz usedAt
    }
    OAuthIdentity {
        uuid id PK
        uuid userId FK
        enum provider "google, forty_two"
        text providerUserId "unique with provider"
    }
    Organization {
        uuid id PK
        text name
        jsonb settings
        enum status "active, suspended"
        timestamptz deletedAt
    }
    Membership {
        uuid id PK
        uuid organizationId FK
        uuid userId FK "unique with organizationId"
        enum role "owner, member; one owner"
    }
    OrganizationInvitation {
        uuid id PK
        uuid organizationId FK
        text email "unique with organizationId"
        text tokenHash UK
        enum status "pending, accepted, revoked, expired"
        uuid invitedById FK
        timestamptz expiresAt
    }
    Contact {
        uuid id PK
        uuid userId FK "who asked"
        uuid contactId FK "unique with userId"
        enum status "pending, accepted"
    }
    Notification {
        uuid id PK
        uuid userId FK
        enum category "invite, alert, update, result, message"
        text type
        text title
        jsonb payload
        text targetUrl
        timestamptz readAt
    }
    File {
        uuid id PK
        uuid ownerId FK
        enum purpose "avatar, question_image, import_file, export"
        text originalName
        text mimeType
        int sizeBytes
        text storageKey UK "never in API responses"
    }
    User ||--o{ AuthToken : has
    User ||--o{ OAuthIdentity : "signs in with"
    User ||--o{ Membership : "belongs to"
    Organization ||--o{ Membership : has
    Organization ||--o{ OrganizationInvitation : sends
    User ||--o{ OrganizationInvitation : invites
    User ||--o{ Contact : adds
    User ||--o{ Notification : receives
    User ||--o{ File : owns
    File |o--o{ User : "avatar of"
```

### Questions, exams, invitations and attempts (Members 2 and 1)

```mermaid
erDiagram
    Question {
        uuid id PK
        uuid organizationId FK
        uuid ownerId FK
        enum type "qcm_single, qcm_multiple, short"
        text text
        jsonb options "[{id, text}]"
        text[] correctOptionIds
        bool partialCredit
        text referenceAnswer
        decimal points
        text[] tags "GIN index"
        enum difficulty "easy, medium, hard"
        uuid imageFileId FK "File, Restrict"
        timestamptz archivedAt
    }
    Exam {
        uuid id PK
        uuid organizationId FK
        uuid ownerId FK
        text title
        text group
        enum type "remote, on_site"
        enum status "draft ... cancelled"
        text code UK "set at publish"
        timestamptz windowStartsAt
        timestamptz windowEndsAt
        int durationMinutes
        int lateJoinMinutes
        bool shuffleQuestions
        bool shuffleOptions
        int drawCount
        enum resultsVisibility "score_only, score_and_corrections"
    }
    ExamQuestion {
        uuid id PK
        uuid examId FK
        uuid questionId FK "unique with examId"
        int position
        jsonb frozen "copy taken at publish"
        uuid imageFileId FK "frozen image, Restrict"
    }
    ExamJoinLink {
        uuid id PK
        uuid examId FK "unique"
        bool enabled
        bool requiresApproval
        int capacity
    }
    ExamInvitation {
        uuid id PK
        uuid examId FK
        text email "unique with examId"
        uuid userId FK "null until the person has an account"
        enum source "email, link"
        enum status "invited ... revoked"
        timestamptz openedAt
        timestamptz joinedAt
        timestamptz startedAt
        timestamptz rulesAcceptedAt "null until the student acknowledges Exam rules"
        timestamptz revokedAt
    }
    Attempt {
        uuid id PK
        uuid examId FK
        uuid studentId FK "unique with examId"
        enum status "invited ... graded"
        timestamptz startedAt
        timestamptz endsAt "server timer"
        int extraSeconds
        timestamptz submittedAt
        enum submitReason
        text lockReason
    }
    AttemptQuestion {
        uuid id PK
        uuid attemptId FK
        uuid examQuestionId FK "unique with attemptId"
        int position
        text[] optionOrder
    }
    Answer {
        uuid id PK
        uuid attemptId FK
        uuid questionId FK "unique with attemptId"
        text[] selectedOptionIds
        text text
        int version
        timestamptz savedAt
    }
    Organization ||--o{ Question : contains
    Organization ||--o{ Exam : contains
    User ||--o{ Question : owns
    User ||--o{ Exam : owns
    Exam ||--o{ ExamQuestion : selects
    Question ||--o{ ExamQuestion : "used in"
    Exam ||--o| ExamJoinLink : "open link"
    Exam ||--o{ ExamInvitation : invites
    User |o--o{ ExamInvitation : "invited as"
    Exam ||--o{ Attempt : "taken as"
    User ||--o{ Attempt : takes
    Attempt ||--o{ AttemptQuestion : gets
    ExamQuestion ||--o{ AttemptQuestion : "shown as"
    Attempt ||--o{ Answer : contains
    Question ||--o{ Answer : "answered in"
```

### Grading, results and exports (Member 3)

```mermaid
erDiagram
    AnswerGrade {
        uuid id PK
        uuid answerId FK "unique"
        uuid attemptId FK "copy"
        uuid examId FK "copy"
        uuid questionId FK "copy"
        decimal autoScore
        enum aiStatus "pending, ready, failed"
        decimal aiScore
        text aiReason
        decimal aiConfidence "0 to 1"
        decimal finalScore
        uuid confirmedById FK
        timestamptz confirmedAt
    }
    AttemptResult {
        uuid id PK
        uuid attemptId FK "unique"
        uuid examId FK "copy"
        uuid studentId FK "copy"
        decimal totalScore
        decimal maxScore
        decimal penaltyPoints
        decimal finalScore
        bool cancelled
        timestamptz publishedAt
    }
    SimilarityPair {
        uuid id PK
        uuid examId FK
        uuid questionId FK
        uuid answerAId FK
        uuid answerBId FK "unique with answerAId"
        decimal score
        enum status "open, dismissed, escalated"
    }
    ExportJob {
        uuid id PK
        uuid examId FK
        uuid requestedById FK
        enum format "pdf, csv, json, xml"
        jsonb filters
        enum status "queued, processing, ready, failed"
        uuid fileId FK "output, SetNull"
        timestamptz expiresAt
    }
    Answer ||--o| AnswerGrade : "graded by"
    Attempt ||--o{ AnswerGrade : has
    Attempt ||--o| AttemptResult : "result of"
    Answer ||--o{ SimilarityPair : "compared in"
    Exam ||--o{ SimilarityPair : has
    Exam ||--o{ ExportJob : "exported by"
    File |o--o| ExportJob : "output of"
```

**QCM grades (US-34).** When ExamSessions emits `attempt.submitted`, Grading writes one `AnswerGrade` per
`qcm_single` or `qcm_multiple` answer, in one transaction: `autoScore` from the key frozen at publish (E1),
`finalScore` equal to it, `aiStatus` null. Short answers are left to the AI flow (US-35). The write is idempotent
(one grade per answer, G1), so a repeated event changes nothing. A regrade
(`POST /exams/{examId}/grading/qcm/regrade`, allowed while the exam is Open, Closed or In review) recomputes
`autoScore` for every submitted QCM answer and creates any missing grade. A grade with `confirmedAt` set keeps the
teacher's `finalScore`; the others follow `autoScore`. Scoring rule (G8):

| Question | Score |
| --- | --- |
| `qcm_single` | `points` when exactly the key option is picked, else 0 |
| `qcm_multiple` | `points` when every key option and no other is picked, else 0 |
| `qcm_multiple` with `partialCredit` | `points × max(0, (right picked − wrong picked) / key size)`, rounded to 2 decimals |

An empty answer scores 0. A question the student never answered has no `Answer` and no grade, and counts as 0. The QCM summary's rates and averages count only the submitted attempts that received the question
(`AttemptQuestion`): with `drawCount`, a student who never saw a question does not lower its rate.

**Short-answer grades (US-35, G9).** On `attempt.submitted`, Grading also writes one `AnswerGrade` per `short`
answer: `aiStatus = pending` and an AI job is queued, or, for a blank answer, `aiStatus = ready` with `aiScore` 0
and no AI call. `autoScore` and `finalScore` stay null. The AI only fills `aiScore`, `aiReason` and `aiConfidence`
(0 to 1, two decimals); only the teacher's `PUT /answers/{answerId}/final-grade` writes `finalScore`, `comment`,
`confirmedById` and `confirmedAt`. The teacher may confirm while the suggestion is pending or failed (grading by
hand). Every confirmation is an audit event `grading.short_answer_confirmed` (G3).

```mermaid
stateDiagram-v2
    [*] --> pending: submitted, text not blank
    [*] --> ready: submitted, blank (score 0)
    pending --> ready: AI suggestion saved
    pending --> failed: AI down after 3 tries, or the answer must be graded by hand
    failed --> pending: teacher asks again (queued)
    ready --> pending: teacher asks again (queued)
    failed --> ready: teacher asks again (streamed)
    ready --> ready: teacher asks again (streamed)
```

`confirmedAt` is independent of `aiStatus`: a confirmed grade keeps its `finalScore` when a new suggestion arrives.
A grade `failed` because the AI refused the answer (possible prompt injection) or the question has no reference
answer stays `failed`: asking again answers 422 `AI_REFUSED` and never calls the AI (G9).

**Similarity pairs (US-36, G5, G10).** A check compares the submitted, non-blank `short` answers of each question
and stores every pair whose score is at least 0.8, once, with `answerAId < answerBId` (the unique key). `score` is
the AI's `0.7 × meaning + 0.3 × wording`, 3 decimals. A new check creates missing pairs as `open` and updates
the score of `open` pairs only; it never changes a `dismissed` or `escalated` pair. Pairs are never deleted.
Decisions are allowed only while the exam is Closed or In review, set `decidedAt`, and are audit events
(`grading.similarity_dismissed`, `grading.similarity_escalated`, G3). Escalating also creates the
`IntegrityCase` through `IntegrityService.openCase` (S5, Member 4; not available yet, so the route answers 501).

```mermaid
stateDiagram-v2
    [*] --> open: check finds score >= 0.8
    open --> open: a new check updates the score
    open --> dismissed: teacher dismisses (false positive)
    open --> escalated: teacher escalates (integrity case opened)
    dismissed --> escalated: teacher changes their mind
```

**Published results (US-38, G2, G11).** `POST /exams/{examId}/results/publish` writes one `AttemptResult` per
**submitted** attempt; a student who never submitted gets none. For each one:

| Column | Value |
| --- | --- |
| `totalScore` | Sum of the attempt's `AnswerGrade.finalScore`; an unanswered question counts 0 |
| `maxScore` | Sum of the frozen `points` of the questions the attempt was given (`attempt_questions`, so a question pool counts only the drawn questions, E6); all exam questions when the attempt has no rows there |
| `penaltyPoints` | The integrity decision's `penaltyPoints` when the decision is `penalty`, else 0 (S4) |
| `cancelled` | The integrity decision is `cancel` |
| `finalScore` | 0 when cancelled, else `max(0, totalScore − penaltyPoints)`; every value rounded to 2 decimals |
| `publishedAt` | The same instant for every row of the exam |

Publishing is refused (409) unless the exam is In review, at least one attempt is submitted, every submitted answer
has a grade, every short-answer grade is confirmed, and no integrity case is open. Open similarity pairs only warn.
The rows, the exam status change, the audit event `grading.results_published` and the students' notifications are
one transaction, taken after the exam row is locked (`ExamsService.lockForAttempt`). The rows never change
afterwards: a second publish finds them and returns the first publication (`attemptId` is unique as a last guard).
Open cases come from `IntegrityService.listOpenCases`. Until Member 4 adds a method for an exam's decisions, Grading
reads `integrity_decisions` itself, read-only (marked `TODO(Member 4, C7)`).

**Student results (US-39, G12).** `GET /students/me/results[/{examId}]` reads the student's own `Attempt` (by
`examId` + `studentId`, unique) and its `AttemptResult`. With no `AttemptResult` the answer is a state only
(`pending`, or `not_published` for a cancelled exam) and nothing else is read. With one, the per-question list comes
from `ExamQuestion.frozen` (E1), `AttemptQuestion` (which questions and options, in the student's order), the
student's `Answer` rows and only `AnswerGrade.finalScore` and `comment`; the key, the reference answer and the
comment are left out with `score_only`. Nothing is written.

**Statistics (US-40, G13).** Analytics writes only `export_jobs`. Per exam it reads the submitted `Attempt` rows,
`AnswerGrade.finalScore`, the frozen questions and, once results are published, the `AttemptResult` rows (else the
total is computed live with the G11 rule and the response is `provisional`). Integrity decisions and alert counts
are read from `integrity_decisions` and `integrity_events`, read-only, until Member 4's `getDecisions` and
`countAlerts` are merged (`TODO(Member 4, C7)`). The index and the trend load all their exams in one query per table.

**Export jobs (US-40, G6, G13).** `POST /exams/{examId}/exports` stores `format` (`pdf` or `csv`; `json` and `xml`
are refused for now) and the page's `filters` (`group`, `from`, `to`, `attempts`), writes the audit event
`analytics.export_requested` in the same transaction, then queues the job id on Redis (queue `export`, the shared
`AiJobQueue`). The row is the truth: jobs still `queued` or `processing` are queued again at start, and a poll of a
`queued` job queues it again if Redis lost it.

```mermaid
stateDiagram-v2
    [*] --> queued: POST (or the same job still waiting is returned)
    queued --> processing: worker takes it
    processing --> ready: file saved (createGenerated), fileId + expiresAt = now + 24 h
    processing --> failed: files method missing, or 2 tries failed (errorMessage)
    ready --> ready: 24 h later the cleanup deletes the File (fileId becomes null, the row stays)
```

`ready` and the `File` row (purpose `export`, owner = `requestedById`) are written in one transaction. Every 15
minutes Analytics deletes the files of jobs whose `expiresAt` has passed with `FilesService.delete`; `file_id` is
`SetNull`, so the job stays as history and the API reports it `expired`.

### Integrity, location, audit and settings (Member 4)

```mermaid
erDiagram
    IntegrityPolicy {
        uuid id PK
        uuid examId FK "unique"
        enum securityLevel "standard, strict, maximum"
        enum violationRule "warn_only, lock_after, auto_submit_after"
        int violationThreshold
    }
    IntegrityEvent {
        uuid id PK
        uuid attemptId FK
        uuid examId FK "copy"
        enum type "FULLSCREEN_EXIT ..."
        enum severity "info, low, medium, high"
        timestamptz occurredAt "client time"
        timestamptz receivedAt "server time"
        int durationMs
        jsonb details
        text clientEventId "unique with attemptId"
        boolean countsAsViolation "not null, default false"
    }
    IntegrityDecision {
        uuid id PK
        uuid attemptId FK "unique"
        uuid examId FK "copy"
        enum decision "accept, penalty, cancel"
        decimal penaltyPoints
        text comment
        uuid decidedById FK
    }
    IntegrityCase {
        uuid id PK
        uuid attemptId FK
        uuid examId FK "copy"
        enum source "similarity, manual"
        uuid similarityPairId FK "unique"
        enum status "open, resolved"
        timestamptz escalatedToAdminAt
    }
    SystemCheck {
        uuid id PK
        uuid attemptId FK
        bool passed
        jsonb results
    }
    LocationRule {
        uuid id PK
        uuid examId FK "unique"
        bool mapEnabled
        decimal centerLat
        decimal centerLng
        int radiusM "50 to 500"
        bool networkEnabled
        text[] ipRanges "CIDR"
        bool roomCodeEnabled
        text roomCodeSecret
    }
    LocationCheck {
        uuid id PK
        uuid attemptId FK
        uuid examId FK "copy"
        enum method "map_area, school_network, room_code, manual"
        enum kind "initial, recheck"
        bool passed
        int distanceM
        int accuracyM
        text failureReason
    }
    AuditEvent {
        uuid id PK
        uuid actorId FK "SetNull"
        text action
        text targetType
        text targetId
        uuid organizationId
        jsonb details
        text ip
    }
    PlatformSetting {
        text key PK
        jsonb value
    }
    Exam ||--o| IntegrityPolicy : "secured by"
    Exam ||--o| LocationRule : "located by"
    Attempt ||--o{ IntegrityEvent : raises
    Attempt ||--o| IntegrityDecision : "decided by"
    Attempt ||--o{ IntegrityCase : "reviewed in"
    SimilarityPair |o--o| IntegrityCase : "escalated as"
    Attempt ||--o{ SystemCheck : runs
    Attempt ||--o{ LocationCheck : runs
    User |o--o{ AuditEvent : performs
```

For US-28, migration `20261202104906_integrity_event_count` adds
`integrity_events.counts_as_violation` as `BOOLEAN NOT NULL DEFAULT false`.
Existing rows receive `false` without reclassifying historical events. When saving a browser event,
the API records whether the exam policy counts it as a violation. Warning totals count the attempt's
saved rows where the column is `true`, so unlocking an attempt preserves its count.

The unique index on `(attempt_id, client_event_id)` lets a browser retry recover the saved event ID
without adding a row. Per attempt, at most 200 log-only events and 200 counted violations are saved (S18).

For US-37, the teacher's review lists derive alert totals from the shared `ALERT_EVENT_FILTER`.
An event qualifies when `countsAsViolation` is true or its type is `SECOND_SESSION` or
`OUT_OF_AREA`. An attempt with a qualifying alert or a similarity case referred for review is
counted once per exam. The similarity case contributes to the affected-attempt count. Alert
severity comes only from qualifying events. The lists use existing records and columns.

## Lifecycles

Each status lives in one table and is changed by one module. Another module that needs a change calls
that module's service. A transition that is not drawn is refused with `409`.

### Exam (table `Exam`, module `exams`, Member 2)

```mermaid
stateDiagram-v2
    [*] --> draft : teacher creates
    draft --> [*] : teacher deletes (no attempts)
    draft --> published : teacher publishes, all sections valid
    published --> cancelled : teacher cancels, before windowStartsAt
    published --> open : server job at windowStartsAt
    open --> closed : last attempt submitted, after windowEndsAt
    closed --> in_review : Grading, automatic scores done
    in_review --> results_published : Grading, teacher publishes results
    cancelled --> [*]
    results_published --> [*]
```

| From | To | Triggered by | Module that asks |
| --- | --- | --- | --- |
| `draft` | `published` | `POST /exams/{id}/publish`: freezes the questions (E1), creates the code (I3), notifies invited students | Exams |
| `published` | `cancelled` | `POST /exams/{id}/cancel`, only before `windowStartsAt`; invitees notified, links stop working | Exams |
| `published` | `open` | Server job at `windowStartsAt` (L1) | Exams |
| `open` | `closed` | After `windowEndsAt` once no started Attempt remains unsubmitted, or after the teacher ends the Exam and submits all remaining started Attempts in the same transaction | Exams / ExamSessions |
| `closed` | `in_review` | Every submitted attempt has its automatic scores (L2) | Grading → Exams |
| `in_review` | `results_published` | `POST /exams/{id}/results/publish`, refused while an answer has no grade, a short answer is unconfirmed or an integrity case is open (G11) | Grading → Exams |

Publishing an already published (or subsequently Open, Closed, In review or Results published)
exam returns its existing code and current status without another freeze or audit event. A
cancelled or archived exam cannot be republished. Pending invitation email delivery is retried
after commit; SMTP acceptance followed by a process crash can cause a duplicate email.

Publication readiness failures return `422` with field errors. Refused with `409`: a cancelled
publication state; editing settings or questions
after `draft` (E2); cancelling once `open`; deleting anything but a `draft` without attempts; any
move backwards; anything after `cancelled`.

### Attempt (table `Attempt`, module `exam-sessions`, Member 2)

```mermaid
stateDiagram-v2
    [*] --> invited : student prepares (lobby)
    invited --> ready : all checks pass, or teacher admits
    ready --> in_progress : student starts, inside the window
    in_progress --> disconnected : heartbeats missing
    disconnected --> in_progress : student reconnects
    in_progress --> locked : violation rule, out of area, or teacher
    disconnected --> locked : teacher
    locked --> in_progress : teacher unlocks
    in_progress --> submitted : student submits, or time is up
    disconnected --> submitted : time is up, or teacher force-submits
    locked --> submitted : teacher force-submits, or time is up
    in_progress --> flagged : auto-submit after N violations
    locked --> flagged : auto-submit after N violations
    submitted --> flagged : alerts or similar answers to review
    submitted --> graded : teacher confirmed every score
    flagged --> graded : teacher confirmed every score and decided
    graded --> [*]
```

| From | To | Triggered by | Module that asks |
| --- | --- | --- | --- |
| (none) | `invited` | `POST /exams/{id}/attempts/prepare` by an invited or approved student (E8) | ExamSessions |
| `invited` | `ready` | Persisted system check passes (Integrity), applicable on-site location methods pass (Location; recorded teacher admission can waive location failure), and `rulesAcceptedAt` is set by the student-owned rules endpoint | ExamSessions, using Integrity and Location evidence |
| `ready` | `in_progress` | `POST /attempts/{id}/start`: fixes the question order and `endsAt` | ExamSessions |
| `in_progress` | `disconnected` and back | Missing heartbeats / `exam:join` again | Integrity → ExamSessions |
| `in_progress` | `locked` | Violation rule "lock after N", `OUT_OF_AREA`, or the teacher | Integrity, Location, ExamSessions |
| `locked` | `in_progress` or `disconnected` | Teacher unlocks before expiry. The Attempt stays disconnected if no healthy lease exists. | ExamSessions |
| running | `submitted` | Student submits, server job at `endsAt`, teacher force-submits, live session ended. Emits `attempt.submitted` | ExamSessions |
| running | `flagged` | Violation rule "auto-submit after N" (also emits `attempt.submitted`) | Integrity → ExamSessions |
| `submitted` | `flagged` | Integrity alerts or an escalated similarity pair | Integrity → ExamSessions |
| `submitted` / `flagged` | `graded` | Every score confirmed (and the integrity decision taken, if flagged) | Grading → ExamSessions |

Teacher actions persist the action, command fingerprint and idempotency receipt in the existing
audit log under the Exam lock. Add time increments the stored personal deadline and extra seconds. Manual
on-site admission sets `admittedAt` and records a successful manual LocationCheck without
starting the Attempt. Message bodies are stored in
recipient notifications, with a redacted generic realtime notice and a lease-protected exam read.

Refused with `409`: starting before `ready` or outside the window; saving an answer or sending
integrity events unless `in_progress`; submitting twice; any move out of `submitted`, `flagged` or
`graded` except the ones drawn. The timer keeps running while `disconnected` or `locked` (E11).

`rulesAcceptedAt` is nullable and has no acceptance backfill: existing Attempts are not presumed
to have acknowledged an Exam's rules. The migration returns preexisting unstarted `ready`
Attempts to `invited`. Preparation or rules acceptance can promote an eligible
Attempt to `ready`; start rechecks all three gates in its transaction even if status is `ready`.
An acknowledgment is recorded once and refused after submission.

### Exam invitation (table `ExamInvitation`, module `invitations`, Member 1)

```mermaid
stateDiagram-v2
    [*] --> invited : teacher invites by email
    invited --> opened : join page opened from the email
    invited --> joined : student joins, email matches
    opened --> joined : student joins, email matches
    [*] --> joined : open link, no approval
    [*] --> pending_approval : open link, approval required
    pending_approval --> joined : teacher approves
    pending_approval --> denied : teacher denies
    invited --> revoked : teacher revokes
    opened --> revoked : teacher revokes
    pending_approval --> revoked : teacher revokes
    joined --> revoked : teacher revokes, before start
    revoked --> invited : address pasted again (I8)
    denied --> invited : address pasted again (I8)
```

`startedAt` is set by Invitations when it receives the `attempt.started` event (I2).

Refused with `409`: joining after the window closes, when revoked or denied, or over capacity;
revoking after the student started (I5); approving or denying anything but `pending_approval`;
resending anything but `invited` or `opened`.

The open-link capacity counts `source = link` rows that are `joined` or `pending_approval` (I10).
`ExamJoinLink.revokedAt` is not used (I9).

Deleting a user is a soft delete, so `userId` keeps pointing at the deleted account. Joining moves it
to the new account with the same email, unless `startedAt` is set (`409`, I25).

## The exam from join to results

How the modules work together during one exam. Each arrow between modules is a call to an exported
service or a domain event (open arrowheads), listed in
[architecture.md](architecture.md#module-interfaces); no module reads another's tables.

```mermaid
sequenceDiagram
    autonumber
    actor S as Student
    actor T as Teacher
    participant INV as Invitations (M1)
    participant ES as ExamSessions (M2)
    participant INT as Integrity (M4)
    participant LOC as Location (M4)
    participant GR as Grading (M3)
    participant AI as AiClient (M3)
    participant EX as Exams (M2)
    participant N as Notifications (M1)

    S->>INV: POST /public/exams/join/{code}
    INV->>INV: check window, email or open-link policy
    INV-->>S: joined (or pending_approval)
    S->>ES: POST /exams/{id}/attempts/prepare
    ES->>INV: canStart(examId, userId)
    ES-->>S: attempt invited, checks to run
    S->>INT: POST /attempts/{id}/system-checks
    S->>LOC: POST /attempts/{id}/location-checks (on-site)
    S->>ES: POST /attempts/{id}/rules/accept
    S->>ES: POST /exams/{id}/attempts/prepare (retry/recover gate state)
    ES->>INT: read persisted system gate
    ES->>LOC: read persisted on-site location gate
    ES->>ES: read rulesAcceptedAt
    ES-->>S: authoritative gate state
    S->>ES: POST /attempts/{id}/start
    ES->>INV: markStarted in the start transaction (I14 interim interface)
    ES-->>S: assignment IDs, option order, serverTime, endsAt
    loop during the exam
        S->>ES: PUT /attempts/{id}/answers/{questionId}
        ES-->>S: saved (questionId, version, savedAt)
        S->>INT: integrity:event, heartbeat
        INT->>ES: lock(attemptId) when the rule says so
        ES-->>T: monitor:update
    end
    S->>ES: POST /attempts/{id}/submit (or API timeout sweep)
    ES-)GR: event attempt.submitted (examId, attemptId, answers)
    GR->>GR: score QCM from the frozen key
    GR->>AI: queue short-answer suggestions
    GR->>EX: markInReview(examId) when all are scored
    T->>GR: PUT /answers/{id}/final-grade (confirm or change)
    T->>INT: POST /attempts/{id}/integrity-decision
    T->>GR: POST /exams/{id}/results/publish
    GR->>INT: hasOpenCases(examId), getDecisions(examId) for penalties
    GR->>EX: markResultsPublished(tx, examId)
    GR->>GR: write AttemptResult rows, audit grading.results_published
    GR->>N: notify(tx, each student with a result, results published)
    GR-->>T: published (after the commit)
    N-->>S: notification:new
```

## Enumerations

Shared enumerations live in `packages/contracts` with exactly the spelling used in `schema.prisma`.

| Enum | Values |
| --- | --- |
| `PlatformRole` | `admin`, `teacher`, `student` |
| `UserStatus` | `active`, `suspended` |
| `OrganizationStatus` | `active`, `suspended` |
| `MembershipRole` | `owner`, `member` |
| `OrganizationInvitationStatus` | `pending`, `accepted`, `revoked`, `expired` |
| `ContactStatus` | `pending`, `accepted` |
| `AuthTokenType` | `email_verification`, `password_reset` |
| `OAuthProvider` | `google`, `forty_two` (URL segment `42`) |
| `NotificationCategory` | `invite`, `alert`, `update`, `result`, `message` |
| `FilePurpose` | `avatar`, `question_image`, `import_file`, `export` |
| `InvitationSource` | `email`, `link` |
| `ExamInvitationStatus` | `invited`, `opened`, `pending_approval`, `joined`, `denied`, `revoked` |
| `QuestionType` | `qcm_single`, `qcm_multiple`, `short` |
| `Difficulty` | `easy`, `medium`, `hard` |
| `ExamType` | `remote`, `on_site` |
| `ExamStatus` | `draft`, `published`, `open`, `closed`, `in_review`, `results_published`, `cancelled` |
| `ResultsVisibility` | `score_only`, `score_and_corrections` |
| `AttemptStatus` | `invited`, `ready`, `in_progress`, `disconnected`, `locked`, `submitted`, `flagged`, `graded` |
| `SubmitReason` | `student`, `time_up`, `teacher`, `violation_rule`, `session_ended` |
| `AiSuggestionStatus` | `pending`, `ready`, `failed` |
| `SimilarityStatus` | `open`, `dismissed`, `escalated` |
| `ExportFormat` | `pdf`, `csv`, `json`, `xml` |
| `ExportStatus` | `queued`, `processing`, `ready`, `failed` |
| `SecurityLevel` | `standard`, `strict`, `maximum` |
| `ViolationRule` | `warn_only`, `lock_after`, `auto_submit_after` |
| `IntegrityEventType` | `FULLSCREEN_EXIT`, `TAB_HIDDEN`, `WINDOW_BLUR`, `COPY_ATTEMPT`, `PASTE_ATTEMPT`, `CUT_ATTEMPT`, `CONTEXT_MENU`, `SELECT_ATTEMPT`, `PRINT_ATTEMPT`, `SHORTCUT_BLOCKED`, `SECOND_SCREEN`, `WINDOW_TOO_SMALL`, `SECOND_SESSION`, `DISCONNECTED`, `RECONNECTED`, `OUT_OF_AREA`, `SIMILAR_ANSWERS` |
| `IntegritySeverity` | `info`, `low`, `medium`, `high` |
| `IntegrityDecisionType` | `accept`, `penalty`, `cancel` |
| `IntegrityCaseSource` | `similarity`, `manual` |
| `IntegrityCaseStatus` | `open`, `resolved` |
| `LocationMethod` | `map_area`, `school_network`, `room_code`, `manual` |
| `LocationCheckKind` | `initial`, `recheck` |

## Migrations

- Every schema change comes with a migration: `pnpm --filter @evalune/api prisma:migrate --name <change>`.
  Read the generated SQL and commit the new folder.
- Never edit a migration that is already merged; create a new one.
- The API container applies migrations on start with `prisma migrate deploy`.

## Demo data

`apps/api/prisma/seed.ts` fills an empty database with fake data: one admin, one organization with
two teachers (Owner and Member), five students, a question bank, and one exam in every status
(draft, published on-site, open with live attempts, closed, in review with AI suggestions and a
similarity case, results published, cancelled).

```bash
pnpm --filter @evalune/api prisma:seed                  # on an empty database
pnpm --filter @evalune/api exec prisma migrate reset    # start over (deletes all data), then seed again
```

Set `EVALUNE_FIXTURE_PASSWORD` in your ignored `apps/api/.env` before running a seed. For Postman, set `demoPassword` as a private local value. Changing the environment variable only affects hashes that a seed writes. Reset existing affected accounts separately.

Apply the checked-in migrations before adding examples for empty tables in a local database.

```bash
pnpm --filter @evalune/api prisma:deploy &&
  pnpm --filter @evalune/api prisma:seed:missing
```

The seed adds named access-control and location fixtures and prints the exam and attempt IDs.
It also adds four types of integrity alerts and an escalated case to the admin dashboard.
Use `teacher@fixtures.evalune.test` to try reading and writing the two draft exams in active and
suspended organizations. For the open on-site exam, use `lobby@fixtures.evalune.test` or
`live@fixtures.evalune.test` for location checks, and `denied@fixtures.evalune.test`,
`revoked@fixtures.evalune.test`, or `uninvited@fixtures.evalune.test` to check the student 404s.
The on-site exam's join window lasts 28 minutes from the first seed. The import and export samples
write CSV files under the API's `UPLOADS_DIR` (default `uploads`).
