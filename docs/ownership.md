# Ownership

Work is split **by feature, not by layer**. Each member owns complete features: the pages (React)
**and** the backend (NestJS module, tables, tests). Figure 3 ("who builds what") is in the
[live spec](https://claude.ai/code/artifact/0de00e46-b030-49df-88a4-f2767b635994).

Ownership means: you build it, you review changes to it, and other
members integrate through your exported service or API rather than editing your code.

## Team roles

| Member | Team role | Responsibilities | Owns |
| --- | --- | --- | --- |
| Member 1 | Product Owner + developer | Keeps the backlog, sets priorities, accepts finished features, speaks for the team at evaluation | Accounts, organizations, invitations, notifications, files |
| Member 2 | Project Manager / Scrum Master + developer | Runs meetings, keeps the board and deadlines, removes blockers | Exam builder, publishing, live exam, live monitor, search |
| Member 3 | AI/ML Lead + developer | Chooses and tests AI models, owns the Python service | File import, AI correction, results, statistics, exports |
| Member 4 | Tech Lead + developer | Sets up the project, decides technical rules, reviews risky PRs | Infrastructure, permissions, anti-cheating, location check |

Members 1 and 2 own the Prisma schema: they design the data model and review every table change.
Member 4 reviews anything touching sockets, auth or Docker.

## Code ownership

| Member | Backend modules (`apps/api/src/modules/`) | Frontend features (`apps/web/src/features/`) | Other |
| --- | --- | --- | --- |
| Member 1 | `auth`, `users`, `organizations`, `invitations`, `notifications`, `files` | `auth`, `account`, `organizations`, `invitations`, `notifications`, `files` | `apps/api/prisma/` (with Member 2) |
| Member 2 | `questions`, `exams`, `exam-sessions` | `question-editor`, `exam-settings`, `publishing`, `live-exam`, `live-monitor`, `search` | `apps/api/prisma/` (with Member 1) |
| Member 3 | `import`, `grading`, `analytics`, `ai-client` | `import`, `ai-correction`, `results`, `analytics`, `exports` | `apps/ai/` |
| Member 4 | `access-control`, `integrity`, `location` | `admin`, `secure-exam`, `location`, `integrity-reports`, `apps/web/src/app/` | `apps/api/src/common/`, `packages/`, `infra/`, `docker-compose.yml` |

`packages/contracts` is shared: each member owns the files of their domain and Member 4 also reviews.
When you open a PR, ask the owner of the area you touched to review it.

## API ownership

| Area | API owner | Frontend consumers |
| --- | --- | --- |
| Authentication, users, organizations, invitations, notifications, files | Member 1 | All members |
| Questions, exams, attempts, live delivery and teacher live actions | Member 2 | Members 1, 2, 3 and 4 |
| Imports, AI jobs, grading, results, analytics and exports | Member 3 | Members 2 and 3 |
| Admin access, authorization guards, integrity, location and system checks | Member 4 | All members |

Admin pages do not change domain ownership. For example, Member 4's admin organization page calls
Member 1's organization domain service through Member 4's admin controllers. Each operation in
[api/openapi.yaml](api/openapi.yaml) carries its owner in `x-owner`.

## Cross-team exceptions

When the page owner and the API owner differ, the page owner builds the UI against the API owner's
contract. Neither edits the other's code without asking.

| Frontend screen owner | Screen / action | API owner |
| --- | --- | --- |
| Member 4 | AdminOrganizationsList and AdminOrganizationDetail | Member 1 organization domain, exposed through Member 4 admin controllers |
| Member 2 | StudentNotifications | Member 1 Notifications API |
| Member 2 | Teacher dashboard organization data | Member 1 Organizations API |
| Member 2 | Wizard import steps | Member 3 Import API and Member 1 Files API |
| Member 2 | Wizard location/security steps | Member 4 Location and Integrity APIs |
| Member 2 | TeacherProjectorRoomCode | Member 4 Location API |
| Member 2 | StudentSecureExam security overlays | Member 4 Integrity API/events |
| Member 2 | Student location/manual admission | Member 4 Location validation; Member 2 attempt admission command |
| Member 3 | Imported questions committed to bank | Member 2 Questions service |
| Member 3 | Similar-answer escalation | Member 4 Integrity service |
| Member 3 | Results publication notification | Member 1 Notification service |
| Member 4 | Integrity automatic lock/submit | Member 2 ExamSessions commands |

Shared UI components and their owners are listed in [design-handoff.md](design-handoff.md#shared-components).

## Page ownership

Every screen has exactly one primary owner. Cross-team contributions remain dependencies rather than
duplicate ownership. Routes, roles, states and stories per screen are in
[design-handoff.md](design-handoff.md#screen-inventory).

| Primary owner | Feature | Screen ID | Route | Cross-team dependency |
|---|---|---|---|---|
| Member 1 | Application | PublicWelcome | `/` | — |
| Member 1 | Authentication | AuthSignIn | `/sign-in` | — |
| Member 1 | Authentication | AuthSignInInvalid | `/sign-in/invalid` | — |
| Member 1 | Authentication | AuthSignInLocked | `/sign-in/locked` | — |
| Member 1 | Authentication | AuthSignInNetwork | `/sign-in/network` | — |
| Member 1 | Authentication | AuthSignUp | `/sign-up` | — |
| Member 1 | Authentication | AuthSignUpSuccess | `/sign-up/success` | — |
| Member 1 | Authentication | AuthOAuthCallback | `/oauth/:provider/:state` | — |
| Member 1 | Authentication | AuthForgotPassword | `/forgot-password` | — |
| Member 1 | Authentication | AuthResetPassword | `/reset-password` | — |
| Member 1 | Authentication | AuthVerifyEmail | `/verify-email` | — |
| Member 1 | Authentication | AuthSignedOut | `/signed-out` | — |
| Member 1 | Authentication | AuthSessionExpired | `/session-expired` | — |
| Member 1 | Invitations | PublicJoinByLink | `/exam/:code` | — |
| Member 1 | Invitations | PublicJoinByLinkState | `/exam/:code/:state` | — |
| Member 1 | Legal | LegalPrivacyPolicy | `/privacy` | — |
| Member 1 | Legal | LegalTermsOfService | `/terms` | — |
| Member 1 | System states | SystemStatus | `/status` | — |
| Member 1 | System states | SystemForbidden | `/403` | — |
| Member 1 | System states | SystemNotFound | `/404` | — |
| Member 1 | System states | SystemError | `/500` | — |
| Member 1 | System states | SystemMaintenance | `/maintenance` | — |
| Member 1 | Shared account | SharedProfile | `/profile` | — |
| Member 1 | Shared account | SharedContacts | `/contacts` | — |
| Member 1 | Shared account | SharedContactsEmpty | `/contacts/empty` | — |
| Member 1 | Notifications | SharedNotifications | `/notifications` | — |
| Member 1 | Shared account | SharedFileManager | `/files` | — |
| Member 1 | Shared account | SharedHelpPage | `/help` | — |
| Member 4 | Platform administration | AdminDashboard | `/admin` | — |
| Member 4 | Platform administration | AdminUsersList | `/admin/users` | — |
| Member 4 | Platform administration | AdminUsersListLoading | `/admin/users/state/loading` | — |
| Member 4 | Platform administration | AdminUsersListEmpty | `/admin/users/state/empty` | — |
| Member 4 | Platform administration | AdminUserDetail | `/admin/users/:id` | — |
| Member 4 | Admin organizations | AdminOrganizationsList | `/admin/organizations` | Member 1 — accounts and notifications |
| Member 4 | Admin organizations | AdminOrganizationDetail | `/admin/organizations/:id` | Member 1 — accounts and notifications |
| Member 4 | Platform administration | AdminPlatformStatistics | `/admin/statistics` | — |
| Member 4 | Platform administration | AdminAuditActivity | `/admin/audit` | — |
| Member 4 | Platform administration | AdminExamsList | `/admin/exams` | — |
| Member 4 | Platform administration | AdminActiveSessions | `/admin/sessions` | — |
| Member 4 | Platform administration | AdminIntegrity | `/admin/integrity` | — |
| Member 4 | Platform administration | AdminSettings | `/admin/settings` | — |
| Member 2 | Dashboard | TeacherDashboard | `/teacher` | — |
| Member 2 | Dashboard | TeacherDashboardEmpty | `/teacher/state/empty` | — |
| Member 2 | Application | TeacherOnboarding | `/teacher/onboarding` | — |
| Member 1 | Organizations | TeacherOrganizationSettings | `/teacher/organization` | — |
| Member 1 | Organizations | TeacherOrganizationMembers | `/teacher/organization/members` | — |
| Member 2 | Examinations | TeacherExamsIndex | `/teacher/exams` | — |
| Member 3 | Results | TeacherExamsIndexEmptyResults | `/teacher/exams/state/empty-results` | — |
| Member 2 | Exam builder | TeacherQuestionBank | `/teacher/questions` | — |
| Member 1 | Invitations | TeacherInvitationsIndex | `/teacher/invitations` | — |
| Member 2 | Live exam | TeacherLiveSessions | `/teacher/live` | — |
| Member 3 | Grading | TeacherGradingIndex | `/teacher/grading` | — |
| Member 4 | Integrity | TeacherIntegrityIndex | `/teacher/integrity` | — |
| Member 3 | Results | TeacherResultsIndex | `/teacher/results` | — |
| Member 3 | Analytics & exports | TeacherAnalyticsIndex | `/teacher/analytics` | — |
| Member 2 | Exam builder | TeacherExamWizard | `/teacher/exams/new` | — |
| Member 2 | Exam builder | TeacherExamWizardStep | `/teacher/exams/new/:step` | — |
| Member 3 | Question import | TeacherImportPreviewHasErrors | `/teacher/exams/new/preview/has-errors` | — |
| Member 3 | Question import | TeacherImportUploadQueued | `/teacher/exams/new/upload/queued` | — |
| Member 2 | Examinations | TeacherExamOverview | `/teacher/exams/:id` | — |
| Member 1 | Invitations | TeacherExamInvitations | `/teacher/exams/:id/invitations` | — |
| Member 1 | Invitations | TeacherExamInvitationsEmpty | `/teacher/exams/:id/invitations/empty` | — |
| Member 2 | Live exam | TeacherLiveMonitor | `/teacher/exams/:id/monitor` | — |
| Member 2 | Live exam | TeacherLiveMonitorEmpty | `/teacher/exams/:id/monitor/empty` | — |
| Member 2 | Live exam | TeacherLiveMonitorConnectionLost | `/teacher/exams/:id/monitor/connection-lost` | — |
| Member 2 | Live exam | TeacherProjectorRoomCode | `/teacher/exams/:id/projector` | — |
| Member 3 | Grading | TeacherGradingOverview | `/teacher/exams/:id/grading` | — |
| Member 3 | Grading | TeacherQcmSummary | `/teacher/exams/:id/grading/qcm` | — |
| Member 3 | Grading | TeacherShortAnswerReview | `/teacher/exams/:id/grading/short` | — |
| Member 3 | Grading | TeacherShortAnswerReviewAiDown | `/teacher/exams/:id/grading/short/ai-down` | — |
| Member 3 | Grading | TeacherSimilarAnswers | `/teacher/exams/:id/grading/similar` | — |
| Member 4 | Integrity | TeacherIntegrityReport | `/teacher/exams/:id/integrity/:student` | — |
| Member 3 | Results | TeacherResultsPublication | `/teacher/exams/:id/results` | — |
| Member 3 | Results | TeacherResultsPublicationBlocked | `/teacher/exams/:id/results/blocked` | — |
| Member 3 | Analytics & exports | TeacherExamAnalytics | `/teacher/exams/:id/analytics` | — |
| Member 2 | Dashboard | StudentDashboard | `/student` | — |
| Member 2 | Dashboard | StudentDashboardEmpty | `/student/state/empty` | — |
| Member 2 | Application | StudentInProgress | `/student/in-progress` | — |
| Member 3 | Results | StudentResultsList | `/student/results` | — |
| Member 3 | Results | StudentResultPending | `/student/results/:id/pending` | — |
| Member 3 | Results | StudentResultNotPublished | `/student/results/:id/not-published` | — |
| Member 3 | Results | StudentResultDetail | `/student/results/:id` | — |
| Member 2 | Notifications | StudentNotifications | `/student/notifications` | Member 1 — accounts and notifications |
| Member 2 | Student exams | StudentExamDetails | `/student/exams/:id` | — |
| Member 2 | Student exams | StudentExamCancelled | `/student/exams/:id/cancelled` | — |
| Member 4 | Security & location | StudentLobby | `/student/exams/:id/lobby` | — |
| Member 4 | Security & location | StudentLobbyFailed | `/student/exams/:id/lobby/failed` | — |
| Member 4 | Security & location | StudentLocationCheck | `/student/exams/:id/location/:state` | — |
| Member 2 | Exam session | StudentWaitingRoom | `/student/exams/:id/waiting` | — |
| Member 2 | Exam session | StudentSecureExam | `/student/exam/:id/session/:state` | Member 4 — security and permissions |
| Member 4 | Product documentation | ProductMap | `/product-map` | — |
| Member 4 | Product documentation | ProductMapFlows | `/product-map/flows` | — |
| Member 4 | Product documentation | ProductMapFoundations | `/product-map/foundations` | — |
| Member 4 | Product documentation | DeveloperHandoff | `/developer-handoff` | All members — ownership review |

## Work breakdown per member

The original backlog from the specification. Tick items here (or move them to the board) as they
are merged.

### Member 1: accounts, organizations, invitations

**Frontend**

- [ ] Sign-up, login, logout pages (US-01, US-02)
- [ ] Profile page with edit form and avatar upload (US-03)
- [ ] Contacts list with add, remove and online dot (US-04)
- [ ] Organization pages: create, members list, invite teachers, change role, remove (US-05, US-06)
- [ ] Invitation page of an exam: paste emails, copy open link, approval list, status per student, resend, revoke (US-07, US-08, US-10)
- [ ] Join page for students coming from a link (US-09)
- [ ] Notification bell, list and toasts (US-41)
- [ ] Upload component with preview, progress bar, delete (US-42)
- [ ] Privacy Policy and Terms of Service pages, linked in the footer (US-43)

**Backend**

- [ ] Auth module: hashed passwords, sessions, logout
- [ ] Users module: profile, avatar, contacts, online status
- [ ] Organizations module: organizations, memberships, Owner/Member
- [ ] Invitations module: link codes, email invitations through Redis jobs and SMTP, join, approve, revoke, expiry
- [ ] Notifications module: `notify(user, message)` used by every member; save and push live
- [ ] Files module: type and size checks, storage, access control, delete
- [ ] Prisma schema co-owner (with Member 2): data model design, review every table change

### Member 2: exam builder and live exam

**Frontend**

- [ ] Question editor: QCM one or several answers, short answer, points, tags, difficulty, image (US-16)
- [ ] Exam settings page: type, window, duration, shuffle, pool, security level, violation rule, results visibility (US-17)
- [ ] Publish button and exam link display (US-19)
- [ ] Search with filters, sort, pages for exams and questions (US-20)
- [ ] Student dashboard with upcoming exams (US-21)
- [ ] Exam page: questions, answer inputs, saved icon, countdown, submit, reconnect banner (US-24 to US-27, US-29)
- [ ] Live monitor: student list, status, progress, action buttons; shows Member 4's alerts (US-30, US-33)

**Backend**

- [ ] Questions module and Exams module: CRUD, pools, shuffle per student, statuses, publishing
- [ ] Socket.IO gateway: login on the socket, one room per exam and one per teacher
- [ ] ExamSessions module: lobby, start, `answer:save` with reply, server timer, auto-submit with a Redis job
- [ ] One live connection per attempt; reconnect support
- [ ] Teacher actions: message, add time, lock, unlock, force-submit, let in
- [ ] Emit an `attempt.submitted` event that Member 3's Grading module listens to
- [ ] Prisma schema co-owner (with Member 1): data model design, review every table change

### Member 3: import, AI correction, results

**Frontend**

- [ ] Import page: upload, template downloads, preview table with OK / Check / Error, edit, save (US-12 to US-15)
- [ ] Short-answer review page: answer, reference, AI score, reason, confidence, accept or change (US-35)
- [ ] Similar answers page (US-36)
- [ ] Results page for students (US-39) and publish button for teachers (US-38)
- [ ] Statistics page with charts and filters, export buttons (US-40)

**Backend**

- [ ] Python service: `/parse`, `/score-short`, `/similarity`
- [ ] Pick and test the language model and the similarity model on our server
- [ ] Import module: file upload, call to the AI service, preview storage, save into questions
- [ ] AiClient module: queue in Redis, time limits, retry, clear error when AI is down
- [ ] Grading module: listen to `attempt.submitted`, correct QCM, request short-answer suggestions, store final scores, publish results
- [ ] Analytics module: statistics, PDF report, CSV export

### Member 4: platform, permissions, anti-cheating, location

**Frontend**

- [ ] React + Vite setup with React Router, main layout, menus per role, pages hidden by role
- [ ] Admin panel: users list, edit, delete, change role (US-11)
- [ ] Lobby system check (US-22)
- [ ] Location settings in the exam settings page: map with radius, IP range, room code switch (US-18)
- [ ] Location check in the lobby, room code input (US-23) and room code display for the projector (US-32)
- [ ] Secure Exam Mode on the exam page: fullscreen, tab/focus detection, blocked actions and shortcuts, screen and window checks, heartbeat, watermark, warnings (US-28)
- [ ] Alerts in the live monitor (US-31) and integrity report page (US-37)

**Backend**

- [ ] Repo setup, lint, format, commit rules, `.env.example`
- [ ] Docker Compose with the 6 containers and volumes; Nginx with HTTPS
- [ ] AccessControl: role and ownership check on every route and socket event
- [ ] Integrity module: save events, count violations, apply the rule (warn, lock, auto-submit), build reports
- [ ] Location module: distance check with accuracy, IP range check, rotating room code, re-check every 5 minutes
