# Page ownership

Every screen has exactly one primary owner. Cross-team contributions remain dependencies rather than duplicate ownership.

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
