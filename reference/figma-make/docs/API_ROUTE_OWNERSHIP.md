# Evalune API route ownership

This contract maps the 94 frontend screens and 43 user stories to the backend work owned by each team member.

The frontend page URL and backend API URL are different concerns. Frontend URLs such as `/teacher/exams/:id/monitor` render pages. Backend URLs below are data and command endpoints served by NestJS.

## API conventions

- Public prefix: `/api/v1`
- Browser authentication: secure, HTTP-only session cookie. Do not store access tokens in `localStorage`.
- IDs: UUIDs in the API. Human invitation codes remain short strings.
- Dates: ISO 8601 UTC strings.
- Pagination: `?page=1&pageSize=25`; responses return `{ data, meta: { page, pageSize, total, pageCount } }`.
- Filtering and sorting: query parameters, for example `?status=published&search=biology&sort=-createdAt`.
- Validation errors: HTTP `422` with `{ code, message, fieldErrors }`.
- Authorization errors: `401` for no session and `403` for an authenticated user without permission.
- Conflicts and invalid state transitions: `409`, for example publishing an invalid exam or submitting twice.
- Every write creates an audit entry and uses Member 1's notification service when another user is affected.
- Commands that may be retried must accept an `Idempotency-Key` header.
- Downloads return a file or a short-lived signed URL. Never expose storage paths.

## Ownership rules

| Area | API owner | Frontend consumers |
|---|---|---|
| Authentication, users, organizations, invitations, notifications, files | Member 1 | All members |
| Questions, exams, attempts, live delivery and teacher live actions | Member 2 | Members 1, 2, 3 and 4 |
| Imports, AI jobs, grading, results, analytics and exports | Member 3 | Members 2 and 3 |
| Admin access, authorization guards, integrity, location and system checks | Member 4 | All members |

Admin pages do not change domain ownership. For example, Member 4's Admin Organization page calls Member 1's organization endpoints. The secure exam page is owned by Member 2, but calls Member 4's integrity and location endpoints.

---

## Member 1 - Accounts, organizations, invitations, notifications and files

### Auth module

| Method | Route | Purpose | Screens / stories |
|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Create an email/password account and send verification email | AuthSignUp; US-01, US-09 |
| `POST` | `/api/v1/auth/login` | Validate credentials and create session | AuthSignIn states; US-02 |
| `POST` | `/api/v1/auth/logout` | Revoke current session and clear cookie | SharedProfile, AuthSignedOut; US-02 |
| `GET` | `/api/v1/auth/session` | Return current user, role, organizations and session expiry | All protected shells; US-02 |
| `POST` | `/api/v1/auth/email-verification/request` | Resend verification email | AuthSignUpSuccess; US-01 |
| `POST` | `/api/v1/auth/email-verification/confirm` | Consume verification token | AuthVerifyEmail; US-01 |
| `POST` | `/api/v1/auth/password/forgot` | Send reset link without revealing account existence | AuthForgotPassword; US-02 |
| `POST` | `/api/v1/auth/password/reset` | Consume reset token and set new password | AuthResetPassword; US-02 |
| `GET` | `/api/v1/auth/oauth/:provider/start` | Start Google or 42 OAuth with PKCE/state | AuthSignIn, AuthSignUp; US-01, US-02 |
| `GET` | `/api/v1/auth/oauth/:provider/callback` | Validate OAuth callback and create/link account | AuthOAuthCallback; US-01, US-02 |
| `POST` | `/api/v1/auth/oauth/link` | Link OAuth identity to an existing account after reauthentication | AuthOAuthCallback link-account state |
| `POST` | `/api/v1/auth/onboarding` | Save teacher/student choice and organization intent | AuthOAuthCallback pick-role state |

Allowed OAuth providers are `google` and `42`. Redirect URIs and secrets are server configuration, never frontend values except public client IDs when required by the provider SDK.

### Users and contacts modules

| Method | Route | Purpose | Screens / stories |
|---|---|---|---|
| `GET` | `/api/v1/users/me` | Load profile | SharedProfile; US-03 |
| `PATCH` | `/api/v1/users/me` | Edit name and profile fields | SharedProfile; US-03 |
| `PUT` | `/api/v1/users/me/avatar` | Attach an uploaded avatar file ID | SharedProfile; US-03, US-42 |
| `DELETE` | `/api/v1/users/me/avatar` | Remove avatar and restore default | SharedProfile; US-03 |
| `GET` | `/api/v1/users/search?query=` | Find users who may be added as contacts | SharedContacts; US-04 |
| `GET` | `/api/v1/contacts` | Paginated contacts with current presence | SharedContacts; US-04 |
| `POST` | `/api/v1/contacts` | Add a contact using `{ userId }` | SharedContacts; US-04 |
| `DELETE` | `/api/v1/contacts/:contactUserId` | Remove contact | SharedContacts; US-04 |

Socket events owned by Member 1: `presence:update` and `notification:new`.

### Organizations module

| Method | Route | Purpose | Screens / stories |
|---|---|---|---|
| `GET` | `/api/v1/organizations` | Organizations visible to current user | Teacher shell and onboarding; US-05 |
| `POST` | `/api/v1/organizations` | Create organization; creator becomes Owner | TeacherOnboarding; US-05 |
| `GET` | `/api/v1/organizations/:organizationId` | Organization settings and permissions | TeacherOrganizationSettings; US-05 |
| `PATCH` | `/api/v1/organizations/:organizationId` | Edit organization settings; Owner only | TeacherOrganizationSettings; US-05, US-06 |
| `GET` | `/api/v1/organizations/:organizationId/members` | List memberships and invitation states | TeacherOrganizationMembers; US-05, US-06 |
| `POST` | `/api/v1/organizations/:organizationId/member-invitations` | Invite one or more teachers | TeacherOnboarding, TeacherOrganizationMembers; US-05 |
| `POST` | `/api/v1/organization-invitations/:token/accept` | Accept teacher invitation | OAuth/onboarding flow; US-05 |
| `PATCH` | `/api/v1/organizations/:organizationId/members/:membershipId` | Change Owner/Member role | TeacherOrganizationMembers; US-06 |
| `DELETE` | `/api/v1/organizations/:organizationId/members/:membershipId` | Remove member and revoke access immediately | TeacherOrganizationMembers; US-06 |
| `POST` | `/api/v1/organizations/:organizationId/transfer-ownership` | Transfer ownership atomically | TeacherOrganizationSettings; US-06 |

Member 4's Admin Organization screens consume separate admin endpoints in Member 4's section; those endpoints call the same organization domain service and tables rather than duplicating organization logic.

### Exam invitations module

| Method | Route | Purpose | Screens / stories |
|---|---|---|---|
| `GET` | `/api/v1/exams/:examId/invitations` | Filterable invitation, approval and participation list | TeacherInvitationsIndex, TeacherExamInvitations; US-07, US-10 |
| `POST` | `/api/v1/exams/:examId/invitations/bulk` | Validate and invite pasted email list | TeacherExamInvitations; US-07 |
| `GET` | `/api/v1/exams/:examId/join-link` | Get active open-link policy and URL | TeacherExamInvitations; US-08 |
| `PUT` | `/api/v1/exams/:examId/join-link` | Create/update open link, approval and capacity policy | TeacherExamInvitations; US-08 |
| `DELETE` | `/api/v1/exams/:examId/join-link` | Revoke open link | TeacherExamInvitations; US-08, US-10 |
| `GET` | `/api/v1/public/exams/join/:code` | Public exam summary and link state without leaking private data | PublicJoinByLink states; US-08, US-09, US-10 |
| `POST` | `/api/v1/public/exams/join/:code` | Join or request approval; require login only when needed | PublicJoinByLink; US-08, US-09 |
| `POST` | `/api/v1/exams/:examId/invitations/:invitationId/approve` | Approve pending request | TeacherExamInvitations; US-08, US-10 |
| `POST` | `/api/v1/exams/:examId/invitations/:invitationId/deny` | Deny pending request | TeacherExamInvitations; US-10 |
| `POST` | `/api/v1/exams/:examId/invitations/:invitationId/resend` | Requeue invitation email | TeacherExamInvitations; US-10 |
| `POST` | `/api/v1/exams/:examId/invitations/:invitationId/revoke` | Revoke invitation and block its token | TeacherExamInvitations; US-10 |

### Notifications module

| Method | Route | Purpose | Screens / stories |
|---|---|---|---|
| `GET` | `/api/v1/notifications` | Paginated notification centre | SharedNotifications, StudentNotifications; US-41 |
| `GET` | `/api/v1/notifications/unread-count` | Lightweight bell counter | Every authenticated shell; US-41 |
| `PATCH` | `/api/v1/notifications/:notificationId/read` | Mark one notification read | Notification pages; US-41 |
| `POST` | `/api/v1/notifications/mark-all-read` | Mark all visible notifications read | Notification pages; US-41 |

Member 1 also exposes an internal NestJS service, not a public route: `notify(userId, type, payload, targetUrl)`. Every member calls this service from the same backend transaction that changes the related data.

### Files module

| Method | Route | Purpose | Screens / stories |
|---|---|---|---|
| `POST` | `/api/v1/files` | Multipart upload with `purpose`; validate MIME, extension and size | Avatar, question image, DOCX, CSV, PDF; US-42 |
| `GET` | `/api/v1/files/:fileId` | Authorized metadata and short-lived download/preview URL | Upload components; US-42 |
| `DELETE` | `/api/v1/files/:fileId` | Delete only when ownership and references allow it | Upload components; US-42 |

The `/files` design is a component/state demonstration, not a standalone product area. Its API is used inside profile, question and import pages.

### Member 1 pages with no API

PublicWelcome, Privacy Policy, Terms, 403, 404, 500, maintenance and help are mostly static. `/status` may call the platform health endpoint defined under shared infrastructure.

---

## Member 2 - Questions, exams and live exam sessions

### Questions module

| Method | Route | Purpose | Screens / stories |
|---|---|---|---|
| `GET` | `/api/v1/organizations/:organizationId/questions` | Search/filter/sort/paginate question bank | TeacherQuestionBank; US-20 |
| `POST` | `/api/v1/organizations/:organizationId/questions` | Create manual question | Manual editor; US-16 |
| `GET` | `/api/v1/questions/:questionId` | Load question and file references | Question editor; US-16 |
| `PATCH` | `/api/v1/questions/:questionId` | Edit type, content, options, key/reference, points, tags and difficulty | Question editor; US-16 |
| `DELETE` | `/api/v1/questions/:questionId` | Archive/delete question when safe | Question bank/editor; US-16 |
| `POST` | `/api/v1/questions/:questionId/duplicate` | Duplicate into the same organization | Question bank |

Member 3 saves confirmed imported questions through an internal Questions service or `POST /organizations/:organizationId/questions/bulk`, implemented by Member 2.

### Exams module

| Method | Route | Purpose | Screens / stories |
|---|---|---|---|
| `GET` | `/api/v1/organizations/:organizationId/exams` | Teacher exam search/filter/sort/pagination | TeacherExamsIndex; US-20 |
| `POST` | `/api/v1/organizations/:organizationId/exams` | Create draft exam | TeacherExamWizard; US-17 |
| `GET` | `/api/v1/exams/:examId` | Full exam overview allowed for current role | TeacherExamOverview, StudentExamDetails; US-19, US-21 |
| `PATCH` | `/api/v1/exams/:examId` | Save draft basics, schedule, delivery, security references and visibility | Wizard; US-17 |
| `DELETE` | `/api/v1/exams/:examId` | Archive a draft according to policy | Teacher exam list |
| `POST` | `/api/v1/exams/:examId/duplicate` | Duplicate exam and questions as a draft | TeacherExamOverview |
| `GET` | `/api/v1/exams/:examId/questions` | Ordered exam questions and pool configuration | Wizard, overview |
| `PUT` | `/api/v1/exams/:examId/questions` | Replace/reorder exam question selection | Wizard; US-16, US-17 |
| `POST` | `/api/v1/exams/:examId/publish` | Validate all sections, publish and return active link | Wizard, overview; US-19 |
| `POST` | `/api/v1/exams/:examId/cancel` | Cancel future exam and notify invitees | StudentExamCancelled |
| `GET` | `/api/v1/students/me/exams` | Upcoming, active and past exam cards | StudentDashboard; US-21 |

Location rules referenced by an exam are owned by Member 4. Invitations are owned by Member 1. Imports are owned by Member 3.

### ExamSessions module - HTTP

| Method | Route | Purpose | Screens / stories |
|---|---|---|---|
| `GET` | `/api/v1/exams/:examId/live-session` | Teacher live-session summary and server time | TeacherDashboard, TeacherLiveSessions; US-30 |
| `POST` | `/api/v1/exams/:examId/live-session` | Open a published exam session | Teacher exam overview; US-30 |
| `GET` | `/api/v1/exams/:examId/live-session/attempts` | Monitor rows, progress and connection state | TeacherLiveMonitor; US-30 |
| `POST` | `/api/v1/exams/:examId/live-session/end` | End session with confirmation and auto-submit policy | TeacherLiveMonitor; US-30, US-33 |
| `POST` | `/api/v1/exams/:examId/attempts/prepare` | Create/recover student's single attempt and return gate state | StudentExamDetails, StudentLobby; US-22 to US-27 |
| `GET` | `/api/v1/attempts/:attemptId` | Recover authoritative attempt, server time and answer versions | StudentInProgress, StudentSecureExam; US-26, US-27 |
| `POST` | `/api/v1/attempts/:attemptId/start` | Start after gates pass; freeze personal question order and end time | StudentWaitingRoom; US-24, US-26 |
| `PUT` | `/api/v1/attempts/:attemptId/answers/:questionId` | HTTP fallback for idempotent autosave | StudentSecureExam; US-25, US-27 |
| `POST` | `/api/v1/attempts/:attemptId/submit` | Final or time-up submission | StudentSecureExam; US-29 |
| `POST` | `/api/v1/attempts/:attemptId/actions/message` | Teacher message | Live monitor; US-33 |
| `POST` | `/api/v1/attempts/:attemptId/actions/add-time` | Add seconds and recalculate server end time | Live monitor; US-33 |
| `POST` | `/api/v1/attempts/:attemptId/actions/lock` | Lock attempt with reason | Live monitor; US-33 |
| `POST` | `/api/v1/attempts/:attemptId/actions/unlock` | Unlock attempt with reason | Live monitor; US-33 |
| `POST` | `/api/v1/attempts/:attemptId/actions/force-submit` | Submit remotely and audit actor | Live monitor; US-33 |
| `POST` | `/api/v1/attempts/:attemptId/actions/admit` | Manual admission after Member 4 gate failure | Live monitor, StudentLocationCheck; US-33 |

### ExamSessions module - Socket.IO contract

| Event | Direction | Acknowledgement / result |
|---|---|---|
| `exam:join` | student -> server | Current attempt snapshot and gate/session state |
| `exam:started` | server -> student | Personal ordered questions, `serverNow`, `endsAt` |
| `answer:save` | student -> server | `{ questionId, version, savedAt }`; reject stale versions |
| `attempt:submit` | student -> server | Final immutable submission result |
| `monitor:update` | server -> teacher | Attempt status, answered count, connection and Member 4 alerts |
| `teacher:action` | teacher -> server | Audited command result |
| `attempt:locked` | server -> student | Reason and warnings remaining |
| `attempt:unlocked` | server -> student | New state |
| `time:changed` | server -> student | New authoritative `endsAt` |

All socket connections authenticate the session, check organization/exam ownership using Member 4 guards, and join one room per attempt plus authorized teacher rooms.

---

## Member 3 - Import, AI correction, grading, results and analytics

### Import module

| Method | Route | Purpose | Screens / stories |
|---|---|---|---|
| `GET` | `/api/v1/imports/templates/:format` | Download canonical `csv` or `docx` template | Import step; US-14 |
| `POST` | `/api/v1/exams/:examId/imports` | Create import job from Member 1 file ID and format | TeacherImportUpload; US-12, US-13 |
| `GET` | `/api/v1/imports/:importId` | Job status, progress and clear failure reason | Parsing/queued states; US-12, US-13 |
| `GET` | `/api/v1/imports/:importId/questions` | Preview rows with OK/Check/Error and issues | TeacherImportPreview; US-12, US-15 |
| `PATCH` | `/api/v1/imports/:importId/questions/:rowId` | Edit one preview row without saving it to bank yet | Import preview; US-15 |
| `POST` | `/api/v1/imports/:importId/questions` | Add preview row | Import preview; US-15 |
| `DELETE` | `/api/v1/imports/:importId/questions/:rowId` | Delete preview row | Import preview; US-15 |
| `POST` | `/api/v1/imports/:importId/answer-key-suggestions` | Queue answer-key suggestion for selected ambiguous rows | Import preview; US-15 |
| `POST` | `/api/v1/imports/:importId/commit` | Validate all rows and save through Member 2 Questions service | Import preview explicit Save; US-15 |
| `POST` | `/api/v1/imports/:importId/retry` | Retry failed/queued AI job safely | AI-down/queued states |

### Grading module

| Method | Route | Purpose | Screens / stories |
|---|---|---|---|
| `GET` | `/api/v1/grading/exams` | Teacher grading work queue | TeacherGradingIndex; US-34 |
| `GET` | `/api/v1/exams/:examId/grading` | Counts, progress and blockers | TeacherGradingOverview; US-34, US-35 |
| `GET` | `/api/v1/exams/:examId/grading/qcm` | QCM summary and answer distribution | TeacherQcmSummary; US-34 |
| `PATCH` | `/api/v1/questions/:questionId/answer-key` | Correct key with explicit reason | TeacherQcmSummary; US-34 |
| `POST` | `/api/v1/exams/:examId/grading/qcm/regrade` | Regrade affected answers atomically | TeacherQcmSummary; US-34 |
| `GET` | `/api/v1/exams/:examId/grading/short-answers` | Filtered/paginated short-answer queue | TeacherShortAnswerReview; US-35 |
| `GET` | `/api/v1/answers/:answerId/grading` | Answer, reference, suggestion, reason, confidence and history | TeacherShortAnswerReview; US-35 |
| `POST` | `/api/v1/answers/:answerId/suggestion` | Queue/retry AI suggestion | TeacherShortAnswerReview; US-35 |
| `PUT` | `/api/v1/answers/:answerId/final-grade` | Accept suggestion or save overridden score and comment | TeacherShortAnswerReview; US-35 |
| `GET` | `/api/v1/exams/:examId/similar-answers` | Side-by-side candidate pairs | TeacherSimilarAnswers; US-36 |
| `POST` | `/api/v1/similarity-pairs/:pairId/dismiss` | Mark false positive | TeacherSimilarAnswers; US-36 |
| `POST` | `/api/v1/similarity-pairs/:pairId/escalate` | Create Member 4 integrity review item | TeacherSimilarAnswers; US-36, US-37 |

The Grading module subscribes internally to Member 2's `attempt.submitted` domain event. QCM grading runs immediately; short-answer suggestions are queued and may fail without blocking manual grading.

### Results module

| Method | Route | Purpose | Screens / stories |
|---|---|---|---|
| `GET` | `/api/v1/results/exams` | Teacher results publication queue | TeacherResultsIndex; US-38 |
| `GET` | `/api/v1/exams/:examId/results/publication` | Checklist, blockers and notification preview | TeacherResultsPublication; US-38 |
| `POST` | `/api/v1/exams/:examId/results/publish` | Freeze/publish results and notify students | TeacherResultsPublication; US-38, US-41 |
| `GET` | `/api/v1/students/me/results` | Only results current student may see | StudentResultsList; US-39 |
| `GET` | `/api/v1/students/me/results/:examId` | Published score and per-question correction; otherwise state only | Student result states; US-39 |
| `GET` | `/api/v1/students/me/results/:examId/report.pdf` | Authorized student PDF report | StudentResultDetail; US-39, US-40 |

Never return hidden scores, correct answers or AI suggestions before results are published.

### Analytics module

| Method | Route | Purpose | Screens / stories |
|---|---|---|---|
| `GET` | `/api/v1/analytics/exams` | Cross-exam teacher summaries | TeacherAnalyticsIndex; US-40 |
| `GET` | `/api/v1/exams/:examId/analytics` | Charts and metrics with filters | TeacherExamAnalytics; US-40 |
| `POST` | `/api/v1/exams/:examId/exports` | Create async export job with `format` and filters | TeacherExamAnalytics; US-40 |
| `GET` | `/api/v1/exports/:exportId` | Export progress, failure or download URL | Export states; US-40 |

MVP formats required by the specification are PDF and CSV. JSON/XML shown in the prototype should be removed or explicitly classified as post-MVP unless the team chooses to implement them.

### Internal FastAPI AI service

These routes are private between NestJS and the Python container; the browser never calls them directly.

| Method | Route | Purpose |
|---|---|---|
| `POST` | `/parse` | Parse DOCX/CSV into normalized preview questions |
| `POST` | `/answer-key` | Suggest an answer key for ambiguous imported questions |
| `POST` | `/score-short` | Return suggested score, reason and confidence |
| `POST` | `/similarity` | Return suspicious answer pairs and similarity scores |
| `GET` | `/health` | AI service readiness for NestJS and operations |

---

## Member 4 - Administration, authorization, integrity and location

### AccessControl and admin routes

| Method | Route | Purpose | Screens / stories |
|---|---|---|---|
| `GET` | `/api/v1/admin/dashboard` | Admin KPI and queue counts | AdminDashboard; US-11 |
| `GET` | `/api/v1/admin/users` | Search/filter/sort/paginate users | AdminUsersList; US-11 |
| `GET` | `/api/v1/admin/users/:userId` | User, roles, status and audit summary | AdminUserDetail; US-11 |
| `PATCH` | `/api/v1/admin/users/:userId` | Edit safe administrative fields | AdminUserDetail; US-11 |
| `PATCH` | `/api/v1/admin/users/:userId/role` | Change platform role with audit | AdminUserDetail; US-11 |
| `POST` | `/api/v1/admin/users/:userId/suspend` | Suspend and revoke active sessions | AdminUserDetail; US-11 |
| `POST` | `/api/v1/admin/users/:userId/restore` | Restore suspended account | AdminUserDetail; US-11 |
| `DELETE` | `/api/v1/admin/users/:userId` | Policy-controlled deletion/anonymization | AdminUserDetail; US-11 |
| `GET` | `/api/v1/admin/organizations` | Admin organization list using Member 1 domain service | AdminOrganizationsList; US-05, US-11 |
| `GET` | `/api/v1/admin/organizations/:organizationId` | Admin organization and membership view | AdminOrganizationDetail; US-05, US-06 |
| `POST` | `/api/v1/admin/organizations/:organizationId/suspend` | Suspend organization access with audit | AdminOrganizationDetail |
| `POST` | `/api/v1/admin/organizations/:organizationId/restore` | Restore organization | AdminOrganizationDetail |
| `GET` | `/api/v1/admin/exams` | Platform exam list and filters | AdminExamsList; US-20 |
| `GET` | `/api/v1/admin/sessions` | Active auth/exam sessions | AdminActiveSessions; US-30 |
| `POST` | `/api/v1/admin/sessions/:sessionId/revoke` | Revoke selected session | AdminActiveSessions |
| `GET` | `/api/v1/admin/audit-events` | Filterable immutable audit log | AdminAuditActivity; US-11, US-41 |
| `GET` | `/api/v1/admin/statistics` | Platform statistics | AdminPlatformStatistics; US-40 |
| `GET` | `/api/v1/admin/integrity-cases` | Escalated integrity queue | AdminIntegrity; US-31, US-37 |
| `GET` | `/api/v1/admin/settings` | Safe public platform settings | AdminSettings |
| `PATCH` | `/api/v1/admin/settings` | OAuth provider toggles, retention and platform policy | AdminSettings |

Member 4 implements reusable NestJS guards and policies for platform role, organization membership, ownership, exam access and attempt ownership. Every member applies them; nobody recreates authorization manually inside controllers.

### System checks and integrity module

| Method | Route | Purpose | Screens / stories |
|---|---|---|---|
| `GET` | `/api/v1/exams/:examId/system-check-policy` | Required browser/device checks and fixes | StudentLobby; US-22 |
| `POST` | `/api/v1/attempts/:attemptId/system-checks` | Record check results and return pass/fail reasons | StudentLobby; US-22 |
| `GET` | `/api/v1/exams/:examId/integrity-policy` | Security level, monitored events and violation rule | Wizard/secure exam; US-17, US-28 |
| `PUT` | `/api/v1/exams/:examId/integrity-policy` | Save security and violation policy | Wizard; US-17 |
| `POST` | `/api/v1/attempts/:attemptId/integrity-events` | HTTP fallback/batch ingestion for client events | StudentSecureExam; US-28, US-31 |
| `GET` | `/api/v1/exams/:examId/integrity` | Teacher integrity case list | TeacherIntegrityIndex; US-37 |
| `GET` | `/api/v1/attempts/:attemptId/integrity-report` | Timeline, evidence and current decision | TeacherIntegrityReport; US-37 |
| `POST` | `/api/v1/attempts/:attemptId/integrity-decision` | Accept, penalize or cancel with required comment | TeacherIntegrityReport; US-37 |

Socket events owned by Member 4: `heartbeat` and `integrity:event`. Member 4 calculates the violation outcome, then calls Member 2's lock/unlock/submit domain commands. Member 2 includes resulting alerts in `monitor:update`.

### Location module

| Method | Route | Purpose | Screens / stories |
|---|---|---|---|
| `GET` | `/api/v1/exams/:examId/location-rule` | Load map/IP/room-code rule | Wizard, location check; US-18, US-23 |
| `PUT` | `/api/v1/exams/:examId/location-rule` | Save map center/radius, CIDR range and room-code policy | Wizard; US-18 |
| `POST` | `/api/v1/attempts/:attemptId/location-checks` | Validate coordinates accuracy/distance, request IP and/or room code | StudentLocationCheck; US-23 |
| `GET` | `/api/v1/exams/:examId/room-code` | Authorized current rotating code and expiry | TeacherProjectorRoomCode; US-32 |
| `POST` | `/api/v1/attempts/:attemptId/location-recheck` | Required five-minute recheck during on-site attempt | Secure exam; US-23 |

The client may submit coordinates for validation, but the API stores only the rounded distance and pass/fail result as stated in the privacy design. IP validation uses the connection IP observed by the server, not an IP supplied by the browser.

### Shared infrastructure endpoints

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/api/v1/health` | Basic API liveness |
| `GET` | `/api/v1/status` | Sanitized service status used by the public status page |
| `GET` | `/api/v1/time` | Optional lightweight authoritative server time; exam payloads should already include it |

---

## Screen-to-owner exceptions developers must know

| Frontend screen owner | Screen / action | API owner |
|---|---|---|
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

## Recommended implementation order

1. Member 4 defines Prisma conventions, guards, audit format, error format and Docker infrastructure.
2. Member 1 implements sessions, users, organizations and files so every other module has identity and tenancy.
3. Member 2 implements questions, exams and attempt state transitions.
4. Members 1 and 2 finish invitations and the student join/start path.
5. Member 4 adds location and integrity gates to the attempt lifecycle.
6. Member 3 implements import against Member 2's question contract.
7. Member 3 implements grading/results from Member 2's `attempt.submitted` event.
8. All members integrate notifications, audit events and real frontend API clients.
9. Add analytics/exports after the core exam lifecycle passes end-to-end tests.

## Definition of done for every API route

- DTO validation and OpenAPI documentation.
- Authentication and correct role/ownership guard.
- Service-level business rule and valid state transition.
- Prisma transaction where multiple records change.
- Audit entry for every write.
- Notification/domain event when another user is affected.
- Unit test for happy path and forbidden path.
- Integration test for validation, conflict and not-found behavior.
- Frontend loading, empty, success and failure state wired to the real response.
- No secrets, storage paths, hidden scores or answer keys leaked.

## Canonical story numbering note

The user-story table is canonical: US-41 notifications, US-42 uploads and US-43 legal pages. A later Member 1 checklist in the original specification accidentally labels these as US-42, US-43 and US-44.
