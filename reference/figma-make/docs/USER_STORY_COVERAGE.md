# User-story coverage

US-01 through US-43 are mapped to implemented routes.

| Story | Requirement | Screens | Owners | Status |
|---|---|---|---|---|
| US-01 | Sign up with email and password | AuthSignUp, AuthSignUpSuccess, AuthOAuthCallback, AuthVerifyEmail | Member 1 | Covered |
| US-02 | Login, logout, protected routes | AuthSignIn, AuthSignInInvalid, AuthSignInLocked, AuthSignInNetwork, AuthOAuthCallback, AuthForgotPassword, AuthResetPassword, AuthSignedOut, AuthSessionExpired, SystemForbidden | Member 1 | Covered |
| US-03 | Profile and avatar | SharedProfile | Member 1 | Covered |
| US-04 | Contacts with live online status | SharedContacts, SharedContactsEmpty | Member 1 | Covered |
| US-05 | Create organization, invite teachers | AdminOrganizationsList, AdminOrganizationDetail, TeacherDashboardEmpty, TeacherOnboarding, TeacherOrganizationSettings, TeacherOrganizationMembers | Member 4, Member 2, Member 1 | Covered |
| US-06 | Owner changes or removes members | AdminOrganizationDetail, TeacherOrganizationSettings, TeacherOrganizationMembers | Member 4, Member 1 | Covered |
| US-07 | Invite students by email list | TeacherExamInvitations, TeacherExamInvitationsEmpty | Member 1 | Covered |
| US-08 | Open link with optional approval | PublicJoinByLink, PublicJoinByLinkState, TeacherExamInvitations | Member 1 | Covered |
| US-09 | Join from link with prefilled email | AuthSignUp, PublicJoinByLink, PublicJoinByLinkState | Member 1 | Covered |
| US-10 | Invitation lifecycle, resend, revoke | PublicJoinByLinkState, TeacherInvitationsIndex, TeacherExamInvitations | Member 1 | Covered |
| US-11 | Admin manages users and roles | AdminDashboard, AdminUsersList, AdminUsersListLoading, AdminUsersListEmpty, AdminUserDetail, AdminOrganizationsList, AdminAuditActivity | Member 4 | Covered |
| US-12 | CSV import with OK/Check/Error | TeacherExamWizardStep, TeacherImportPreviewHasErrors | Member 2, Member 3 | Covered |
| US-13 | DOCX template and assisted import | TeacherExamWizardStep, TeacherImportUploadQueued | Member 2, Member 3 | Covered |
| US-14 | Template downloads | TeacherExamWizardStep | Member 2 | Covered |
| US-15 | Edit, delete, add in preview with explicit save | TeacherExamWizardStep, TeacherImportPreviewHasErrors | Member 2, Member 3 | Covered |
| US-16 | Manual question editor | TeacherExamWizardStep | Member 2 | Covered |
| US-17 | Exam type, window, delivery, security, results | TeacherExamWizard, TeacherExamWizardStep | Member 2 | Covered |
| US-18 | On-site map, IP, room code | TeacherExamWizardStep | Member 2 | Covered |
| US-19 | Publish and get active link | TeacherExamWizardStep, TeacherExamOverview | Member 2 | Covered |
| US-20 | Search, filter, sort, paginate | AdminExamsList, TeacherExamsIndex, TeacherExamsIndexEmptyResults, TeacherQuestionBank | Member 4, Member 2, Member 3 | Covered |
| US-21 | Upcoming-exam dashboard | TeacherDashboard, StudentDashboard, StudentDashboardEmpty, StudentExamDetails, StudentExamCancelled | Member 2 | Covered |
| US-22 | System checks with pass/fail/fix | StudentLobby, StudentLobbyFailed | Member 4 | Covered |
| US-23 | Location gate with clear failure reason | StudentLocationCheck | Member 4 | Covered |
| US-24 | Fullscreen start and personal order | StudentWaitingRoom, StudentSecureExam | Member 2 | Covered |
| US-25 | Server-confirmed autosave | StudentSecureExam | Member 2 | Covered |
| US-26 | Server countdown | StudentWaitingRoom, StudentSecureExam | Member 2 | Covered |
| US-27 | Reconnect and refresh recovery | StudentInProgress, StudentSecureExam | Member 2 | Covered |
| US-28 | Rule warning and warnings remaining | StudentSecureExam | Member 2 | Covered |
| US-29 | Final submission | StudentSecureExam | Member 2 | Covered |
| US-30 | Live student status and progress | AdminActiveSessions, TeacherDashboard, TeacherLiveSessions, TeacherLiveMonitor, TeacherLiveMonitorEmpty, TeacherLiveMonitorConnectionLost | Member 4, Member 2 | Covered |
| US-31 | Live integrity alerts | AdminIntegrity, TeacherLiveMonitor, TeacherIntegrityReport | Member 4, Member 2 | Covered |
| US-32 | Rotating projector room code | TeacherProjectorRoomCode | Member 2 | Covered |
| US-33 | Message, add time, lock, unlock, force submit, admit | TeacherLiveMonitor, StudentLocationCheck, StudentSecureExam | Member 2, Member 4 | Covered |
| US-34 | Instant QCM grading | TeacherGradingIndex, TeacherGradingOverview, TeacherQcmSummary | Member 3 | Covered |
| US-35 | Assisted short-answer review | TeacherGradingOverview, TeacherShortAnswerReview, TeacherShortAnswerReviewAiDown | Member 3 | Covered |
| US-36 | Side-by-side similar answers | TeacherSimilarAnswers | Member 3 | Covered |
| US-37 | Integrity timeline and decision | AdminIntegrity, TeacherIntegrityIndex, TeacherIntegrityReport | Member 4 | Covered |
| US-38 | Publish results, notify students | TeacherResultsIndex, TeacherResultsPublication, TeacherResultsPublicationBlocked, StudentNotifications | Member 3, Member 2 | Covered |
| US-39 | Results only after publication | StudentResultsList, StudentResultPending, StudentResultNotPublished, StudentResultDetail | Member 3 | Covered |
| US-40 | Analytics with filters and export | AdminPlatformStatistics, TeacherAnalyticsIndex, TeacherExamAnalytics | Member 4, Member 3 | Covered |
| US-41 | Toast plus notification-centre entry | SharedNotifications, AdminUsersList, AdminUserDetail, AdminAuditActivity, TeacherOrganizationMembers, TeacherExamInvitations, TeacherResultsPublication, StudentNotifications | Member 1, Member 4, Member 3, Member 2 | Covered |
| US-42 | Validated uploads | SharedProfile, SharedFileManager, TeacherExamWizardStep | Member 1, Member 2 | Covered |
| US-43 | Privacy Policy and Terms in footers | PublicWelcome, LegalPrivacyPolicy, LegalTermsOfService, SharedHelpPage | Member 1 | Covered |
