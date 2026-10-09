# User stories

Canonical list of the 43 MVP stories. Each story becomes one or more tickets; the owner builds both
the page and the backend for it. **Done when** is what the reviewer checks before merging.

- Behaviour details: [features.md](features.md).
- API routes per story: search `x-user-stories` in [api/openapi.yaml](api/openapi.yaml).
- Screens: IDs from [design-handoff.md](design-handoff.md#screen-inventory).
- **Owner** is the story owner from the specification. **Screen owners** are the primary owners of the
  screens that cover it ([ownership.md](ownership.md#page-ownership)); when they differ, the story owner
  owns the API and business rules and the screen owner builds the page against that API.

Numbering is canonical: US-41 notifications, US-42 uploads, US-43 legal pages. An older member checklist
labelled these US-42 to US-44; that labelling is wrong.

## Accounts, organizations, invitations

| ID | As a... | I want to... | Done when | Owner | Screens (screen owners) |
| --- | --- | --- | --- | --- | --- |
| US-01 | Visitor | Sign up with email and password | Password stored hashed; invalid fields refused in the form and by the API | Member 1 | `AuthSignUp`, `AuthSignUpSuccess`, `AuthOAuthCallback`, `AuthVerifyEmail` (Member 1) |
| US-02 | User | Log in and log out | Session created and removed; protected pages redirect to login | Member 1 | `AuthSignIn`, `AuthSignInInvalid`, `AuthSignInLocked`, `AuthSignInNetwork`, `AuthOAuthCallback`, `AuthForgotPassword`, `AuthResetPassword`, `AuthSignedOut`, `AuthSessionExpired`, `SystemForbidden` (Member 1) |
| US-03 | User | Edit my profile and upload an avatar | Changes saved; default avatar when none | Member 1 | `SharedProfile` (Member 1) |
| US-04 | User | Add or remove contacts and see who is online | List updates live when someone connects or disconnects | Member 1 | `SharedContacts`, `SharedContactsEmpty` (Member 1) |
| US-05 | Teacher | Create an organization and invite other teachers | Invited teachers join as Members; I am Owner | Member 1 | `AdminOrganizationsList`, `AdminOrganizationDetail`, `TeacherDashboardEmpty`, `TeacherOnboarding`, `TeacherOrganizationSettings`, `TeacherOrganizationMembers` (Member 4, Member 2, Member 1) |
| US-06 | Owner | Remove a member or change their role in my organization | Removed member loses access at once | Member 1 | `AdminOrganizationDetail`, `TeacherOrganizationSettings`, `TeacherOrganizationMembers` (Member 4, Member 1) |
| US-07 | Teacher | Invite students by pasting a list of emails | Each email receives an invitation with the exam link | Member 1 | `TeacherExamInvitations`, `TeacherExamInvitationsEmpty` (Member 1) |
| US-08 | Teacher | Share an open link, with optional approval | Anyone with the link can join; if approval is on, I approve before they can start | Member 1 | `PublicJoinByLink`, `PublicJoinByLinkState`, `TeacherExamInvitations` (Member 1) |
| US-09 | Student | Join an exam from a link, signing up if needed | Exam appears on my dashboard; email pre-filled on sign-up | Member 1 | `AuthSignUp`, `PublicJoinByLink`, `PublicJoinByLinkState` (Member 1) |
| US-10 | Teacher | See who opened, joined and started; resend or revoke | Invitation list shows each status; revoked links stop working | Member 1 | `PublicJoinByLinkState`, `TeacherInvitationsIndex`, `TeacherExamInvitations` (Member 1) |
| US-11 | Admin | View, edit and delete users and change roles | Changes apply on the user's next page load | Member 4 | `AdminDashboard`, `AdminUsersList`, `AdminUsersListLoading`, `AdminUsersListEmpty`, `AdminUserDetail`, `AdminOrganizationsList`, `AdminAuditActivity` (Member 4) |

## Creating exams

| ID | As a... | I want to... | Done when | Owner | Screens (screen owners) |
| --- | --- | --- | --- | --- | --- |
| US-12 | Teacher | Import an exam from a .csv file | Questions appear in a preview table with OK / Check / Error | Member 3 | `TeacherExamWizardStep`, `TeacherImportPreviewHasErrors` (Member 2, Member 3) |
| US-13 | Teacher | Import an exam from a .docx file | Template files are read by rules; other layouts are read by AI | Member 3 | `TeacherExamWizardStep`, `TeacherImportUploadQueued` (Member 2, Member 3) |
| US-14 | Teacher | Download the .csv and .docx templates | Both files download from the import page | Member 3 | `TeacherExamWizardStep` (Member 2) |
| US-15 | Teacher | Fix, delete or add questions in the preview | Changes are saved only when I click Save | Member 3 | `TeacherExamWizardStep`, `TeacherImportPreviewHasErrors` (Member 2, Member 3) |
| US-16 | Teacher | Write or edit questions by hand | QCM (one or several answers) and short answer, with points, tags, difficulty, image | Member 2 | `TeacherExamWizardStep` (Member 2) |
| US-17 | Teacher | Set exam type, time window, duration, shuffle, pool, security level, violation rule, results visibility | All settings are saved and applied during the exam | Member 2 | `TeacherExamWizard`, `TeacherExamWizardStep` (Member 2) |
| US-18 | Teacher | Set the location check for an on-site exam | Map area with radius, school network, and/or room code | Member 4 | `TeacherExamWizardStep` (Member 2) |
| US-19 | Teacher | Publish the exam and get its link | Link is active; invited students are notified | Member 2 | `TeacherExamWizardStep`, `TeacherExamOverview` (Member 2) |
| US-20 | Teacher | Search my exams and questions | Filters, sorting and pages | Member 2 | `AdminExamsList`, `TeacherExamsIndex`, `TeacherExamsIndexEmptyResults`, `TeacherQuestionBank` (Member 4, Member 2, Member 3) |

## Taking the exam

| ID | As a... | I want to... | Done when | Owner | Screens (screen owners) |
| --- | --- | --- | --- | --- | --- |
| US-21 | Student | See my upcoming exams | Dashboard shows date, window, duration and type | Member 2 | `TeacherDashboard`, `StudentDashboard`, `StudentDashboardEmpty`, `StudentExamDetails`, `StudentExamCancelled` (Member 2) |
| US-22 | Student | Run the system check in the lobby | Each check shows pass or fail with a clear fix | Member 4 | `StudentLobby`, `StudentLobbyFailed` (Member 4) |
| US-23 | Student | Pass the location check for an on-site exam | I start only when the check passes; I see why it fails | Member 4 | `StudentLocationCheck` (Member 4) |
| US-24 | Student | Start the exam in fullscreen | Questions appear only in fullscreen, in my own order | Member 2 | `StudentWaitingRoom`, `StudentSecureExam` (Member 2) |
| US-25 | Student | Have my answers saved automatically | Saved icon after the server confirms | Member 2 | `StudentSecureExam` (Member 2) |
| US-26 | Student | See the time left | Countdown matches the server | Member 2 | `StudentWaitingRoom`, `StudentSecureExam` (Member 2) |
| US-27 | Student | Continue after a disconnection or refresh | Answers are there; I continue where I was | Member 2 | `StudentInProgress`, `StudentSecureExam` (Member 2) |
| US-28 | Student | Be warned when I break a rule | Message says what happened and how many warnings are left | Member 4 | `StudentSecureExam` (Member 2) |
| US-29 | Student | Submit my exam | Confirmation shown; answers are final | Member 2 | `StudentSecureExam` (Member 2) |

## During the exam (teacher)

| ID | As a... | I want to... | Done when | Owner | Screens (screen owners) |
| --- | --- | --- | --- | --- | --- |
| US-30 | Teacher | See each student's status and progress live | Status and answered count update within seconds | Member 2 | `AdminActiveSessions`, `TeacherDashboard`, `TeacherLiveSessions`, `TeacherLiveMonitor`, `TeacherLiveMonitorEmpty`, `TeacherLiveMonitorConnectionLost` (Member 4, Member 2) |
| US-31 | Teacher | Get anti-cheating alerts live | Each alert shows student, type and time | Member 4 | `AdminIntegrity`, `TeacherLiveMonitor`, `TeacherIntegrityReport` (Member 4, Member 2) |
| US-32 | Teacher | Show the room code on the projector | Big 6-digit code that changes every 60 seconds | Member 4 | `TeacherProjectorRoomCode` (Member 2) |
| US-33 | Teacher | Message, add time, lock, unlock, force-submit, or let a student in | Action reaches the student at once and is logged | Member 2 | `TeacherLiveMonitor`, `StudentLocationCheck`, `StudentSecureExam` (Member 2, Member 4) |

## Correction and results

| ID | As a... | I want to... | Done when | Owner | Screens (screen owners) |
| --- | --- | --- | --- | --- | --- |
| US-34 | Teacher | Get QCM corrected automatically | Scores exist as soon as the student submits | Member 3 | `TeacherGradingIndex`, `TeacherGradingOverview`, `TeacherQcmSummary` (Member 3) |
| US-35 | Teacher | Review short answers with AI suggestions | I see answer, reference, AI score, reason, confidence; I accept or change | Member 3 | `TeacherGradingOverview`, `TeacherShortAnswerReview`, `TeacherShortAnswerReviewAiDown` (Member 3) |
| US-36 | Teacher | See answers that are too similar between students | Pairs listed side by side | Member 3 | `TeacherSimilarAnswers` (Member 3) |
| US-37 | Teacher | Read a student's integrity report and decide | Timeline of events; accept, penalty or cancel with a comment | Member 4 | `AdminIntegrity`, `TeacherIntegrityIndex`, `TeacherIntegrityReport` (Member 4) |
| US-38 | Teacher | Publish results | Students are notified; nothing visible before | Member 3 | `TeacherResultsIndex`, `TeacherResultsPublication`, `TeacherResultsPublicationBlocked`, `StudentNotifications` (Member 3, Member 2) |
| US-39 | Student | See my score and corrections | Score per question after publication | Member 3 | `StudentResultsList`, `StudentResultPending`, `StudentResultNotPublished`, `StudentResultDetail` (Member 3) |
| US-40 | Teacher | See statistics and export PDF / CSV | Charts with filters; files download correctly | Member 3 | `AdminPlatformStatistics`, `TeacherAnalyticsIndex`, `TeacherExamAnalytics` (Member 4, Member 3) |

## Across the platform

| ID | As a... | I want to... | Done when | Owner | Screens (screen owners) |
| --- | --- | --- | --- | --- | --- |
| US-41 | User | Get a notification for every create, update or delete that concerns me | Toast plus notification center entry | Member 1 | `SharedNotifications`, `AdminUsersList`, `AdminUserDetail`, `AdminAuditActivity`, `TeacherOrganizationMembers`, `TeacherExamInvitations`, `TeacherResultsPublication`, `StudentNotifications` (Member 1, Member 4, Member 3, Member 2) |
| US-42 | User | Upload and delete files (avatar, question images, import files) | Type and size checked on both sides; preview; progress bar | Member 1 | `SharedProfile`, `SharedFileManager`, `TeacherExamWizardStep` (Member 1, Member 2) |
| US-43 | Visitor | Read the Privacy Policy and Terms of Service | Linked in the footer of every page, real content | Member 1 | `PublicWelcome`, `LegalPrivacyPolicy`, `LegalTermsOfService`, `SharedHelpPage` (Member 1) |

## Writing new stories

New stories need the Product Owner's approval. Add them to the right section with the next free ID
(US-44 onward), a measurable **Done when**, one owner, and the screens and API routes that cover them.
