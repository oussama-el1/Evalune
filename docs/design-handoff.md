# Design handoff

How to turn the design prototype into production pages.

## The prototype

`reference/figma-make/` is the clickable design prototype (React 19, Vite, Tailwind v4, demo data).

- **Read it, copy from it, never edit it.** It is a reference snapshot, not part of the build.
- It runs on demo data (`src/data/sample.ts`, `src/lib/store.tsx`); production pages call the real API
  ([api/openapi.yaml](api/openapi.yaml)) and socket events ([api/socket-events.md](api/socket-events.md)).
- Its demo route guards only hide pages. Real authorization is server-side
  ([authorization-matrix.md](authorization-matrix.md)).
- Its `src/features/*` folders (`public-auth`, `teacher-organization`, `exam-session`,
  `review-analytics`, `student`, `admin`) are grouped by screen family. Production code goes into the
  per-owner folders of `apps/web/src/features/` ([ownership.md](ownership.md#code-ownership)).
- The `/files` screen is a component / state demo, not a standalone product area: its API is used
  inside the profile, question and import pages.
- Public, legal and system pages (welcome, privacy, terms, 403, 404, 500, maintenance, help) are
  mostly static; `/status` calls `GET /api/v1/status`.
- Development catalog: run the prototype and open `#/developer-handoff`. Every "Open screen" action
  switches to an allowed demo role and opens the route with seeded data. It is development-only.

## Design rules

From `reference/figma-make/guidelines/Guidelines.md` and `src/index.css`:

- **Stance:** Swiss-influenced minimalist information design. True-white surfaces on Cool Canvas,
  hairline rules, **Evergreen** as the single brand color, **Signal Yellow** only for attention.
- **Type:** Instrument Sans for UI and wordmark. IBM Plex Mono only for timers, codes, IDs, IP ranges
  and tabular status numbers. Scale (size/line-height px): 36/42 display, 30/38 title, 22/30 section,
  17/25 card, 15/23 body, 13/18 meta.
- **Tokens:** semantic CSS variables in `reference/figma-make/src/index.css` (light, plus a `.dark`
  placeholder). Copy them into `packages/ui`; do not hard-code hex values in features.

  | Token | Light | Use |
  | --- | --- | --- |
  | `--canvas` | `#F3F5F4` | Page background |
  | `--surface` | `#FFFFFF` | Cards, panels |
  | `--graphite` | `#171B1A` | Main text |
  | `--muted` | `#5E6966` | Secondary text |
  | `--line` / `--line-strong` | `#D9DEDB` / `#BCC4C0` | Hairline rules, borders |
  | `--evergreen` | `#123F36` | Brand, primary actions, focus ring |
  | `--signal` / `--signal-ink` | `#F2B705` / `#6B5100` | Attention only |
  | `--ocean` | `#315E72` | Info |
  | `--leaf` | `#2F7258` | Success |
  | `--oxide` | `#B54235` | Danger, errors |

- **Shape:** radii 6–10 px. Shadows only for overlays (dialogs, drawers, menus).
- **Status:** always icon + text + color, never color alone. Use the exact exam and attempt status
  names from [project-overview.md](project-overview.md#exam-status).
- **Copy:** calm, precise, no exclamation marks, no hype.
- **Accessibility:** WCAG AA contrast, visible focus, keyboard support, reduced motion, labelled
  form errors, table semantics, focus management in dialogs.

## Figma structure

- 00 — Cover, Sitemap & Flow Map
- 01 — Foundations & Shared Components
- 02 — Member 1 — Accounts, Organizations & Invitations
- 03 — Member 2 — Exam Builder & Live Exam
- 04 — Member 3 — Import, Grading, Results & Analytics
- 05 — Member 4 — Admin, Permissions, Security & Location
- 06 — Cross-Team End-to-End Flows
- 07 — Edge Cases & Archived States

Frame names follow `MEMBER / FEATURE / SCREEN / BREAKPOINT / STATE`. The exact frame names per
screen are in `figmaFrames` of [design/screen-manifest.json](design/screen-manifest.json).

## Screen manifest

[design/screen-manifest.json](design/screen-manifest.json) is the machine-readable inventory
(identical to `reference/figma-make/docs/screen-manifest.json`). One entry per screen:

| Field | Meaning |
| --- | --- |
| `id`, `title` | Screen ID used everywhere in these docs |
| `owner`, `feature` | Primary owner and feature group |
| `route`, `demoRoute` | Production route pattern and a concrete demo URL |
| `roles` | Prototype roles that may open it (`admin`, `owner`, `member`, `student`, `visitor`) |
| `userStories` | Stories the screen covers |
| `breakpoints`, `states` | What to build and capture (Desktop 1440, Mobile 390; Default, Empty, Loading, Error / blocked…) |
| `interactions`, `modalsAndDrawers`, `components` | What the screen does and uses |
| `requiredData`, `dependencies`, `crossTeamDependencies` | Data and other owners it needs |
| `sourceFile` | Prototype source, relative to `reference/figma-make/` |
| `figmaFrames` | Frame names to capture |

## Definition of done for a page

- Matches the prototype screen and every listed state and breakpoint.
- Wired to the real API: loading, empty, success and failure states use real responses.
- Uses shared components and tokens from `packages/ui`; no copy-pasted variants.
- Accessible per the rules above.
- No data the user's role may not see is fetched "just to hide it".

## Shared components

Shared assets have one primary owner and explicit consumers. Production versions go in
`packages/ui` (Member 4 owns the package; the component owner below builds the component). Source
paths are relative to `reference/figma-make/`.

| Component | Primary owner | Consumers | Variants | States | Accessibility | Source | Data interface |
|---|---|---|---|---|---|---|---|
| Evalune logo | Member 1 | All members | Brand, mark, inverse | Default, compact | Accessible name when linked | src/foundations/Logo.tsx | Presentation props |
| Design tokens | Member 4 | All members | Light, dark | Default, focus, reduced motion | WCAG AA contrast; visible focus | src/index.css | CSS custom properties |
| Typography | Member 4 | All members | Display, title, section, body, meta, mono | Responsive sizes | Semantic hierarchy | src/index.css | Tailwind theme tokens |
| SVG icon system | Member 4 | All members | Named icons, sizes | Decorative, labeled | aria-hidden or accessible label | src/foundations/Icons.tsx | IconName |
| Buttons | Member 4 | All members | Primary, secondary, tertiary, danger, success | Default, hover, disabled, loading | Keyboard and focus-visible | src/components/ui.tsx | ButtonHTMLAttributes |
| Inputs & form validation | Member 1 | Members 1–4 | Input, textarea, select, checkbox, radio, switch | Default, invalid, disabled | Labels and described errors | src/components/ui.tsx | Native input props |
| Status chips | Member 2 | Members 2–4 | Exam, attempt, semantic tones | All domain statuses | Text and icon, not color alone | src/components/ui.tsx | ExamStatus \| AttemptStatus |
| Tables & pagination | Member 4 | Members 1–4 | Sortable, selectable, paginated | Loading, empty, populated | Table semantics and aria-sort | src/components/ui.tsx | Column and page props |
| Dialogs & drawers | Member 4 | Members 1–4 | Confirm, destructive, side drawer | Open, pending, error | Focus management and Escape | src/components/ui.tsx | Dialog content props |
| Toasts & notifications | Member 1 | Members 1–4 | Success, info, warning, error | Unread, read, timed | Status announcements and dismiss | src/components/ui.tsx; src/components/shells.tsx | Toast \| Notice |
| Search | Member 2 | Members 1–4 | Inline, command search | Empty, results | Search label and keyboard support | src/components/ui.tsx; src/components/shells.tsx | Search query |
| Uploads | Member 1 | Members 1 and 3 | Avatar, file, import | Idle, progress, invalid, success | File type/size errors in text | src/components/ui.tsx | File metadata |
| Charts | Member 3 | Members 3 and 4 | Bar, distribution, trend | Loading, empty, filtered | Text summaries and labels | src/components/ui.tsx | Series data |
| Maps | Member 4 | Members 2 and 4 | Radius, student marker | Inside, outside, denied | Non-map textual result | src/features/teacher-organization/wizard.tsx | Radius and coordinates |
| Application shells | Member 4 | All members | Public, auth, admin, teacher, student, exam | Desktop, mobile, compact | Landmarks and skip target | src/components/shells.tsx | Role and children |
| Route guards | Member 4 | All members | Public, role restricted | Allowed, forbidden, signed out | Clear recovery action | src/App.tsx | ScreenEntry.roles |
| Demo data types | Member 4 | All members | Seed records | Populated and edge data | Non-sensitive fixtures | src/data/sample.ts | Domain fixture types |
| User and role types | Member 1 | All members | Admin, owner, member, student, visitor | Active, suspended | Authorization is server-enforced | src/lib/store.tsx | Role |
| Examination types | Member 2 | Members 2–4 | Remote, on-site; lifecycle statuses | Draft through published | Status text plus icon | src/data/sample.ts | Exam |
| Attempt types | Member 2 | Members 2–4 | Attempt lifecycle | Ready through graded | Status text plus icon | src/data/sample.ts | LiveStudent \| AttemptStatus |
| WebSocket event contracts | Member 2 | Members 1–4 | Presence, timer, autosave, integrity, monitor | Connected, reconnecting, stale | Announce consequential updates | src/features/exam-session/screens.tsx | Documented event payloads |

## Screen inventory

Source paths are relative to `reference/figma-make/`. The Roles column is empty in the source manifest for
screens under `/admin`, `/teacher` and `/student`; access to those follows the area
([authorization-matrix.md](authorization-matrix.md)).

| ID | Screen | Owner | Feature | Route | Roles | Stories | Captures | States | Source | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| PublicWelcome | Public Welcome | Member 1 | Application | `/` | admin, owner, member, student, visitor | US-43 | Desktop 1440 | Default | src/features/public-auth/screens.tsx | Ready |
| AuthSignIn | Auth Sign In | Member 1 | Authentication | `/sign-in` | admin, owner, member, student, visitor | US-02 | Desktop 1440 | Default | src/features/public-auth/screens.tsx | Ready |
| AuthSignInInvalid | Auth Sign In Invalid | Member 1 | Authentication | `/sign-in/invalid` | admin, owner, member, student, visitor | US-02 | Desktop 1440 | Default, Error / blocked | src/features/public-auth/screens.tsx | Ready |
| AuthSignInLocked | Auth Sign In Locked | Member 1 | Authentication | `/sign-in/locked` | admin, owner, member, student, visitor | US-02 | Desktop 1440 | Default, Error / blocked | src/features/public-auth/screens.tsx | Ready |
| AuthSignInNetwork | Auth Sign In Network | Member 1 | Authentication | `/sign-in/network` | admin, owner, member, student, visitor | US-02 | Desktop 1440 | Default, Error / blocked | src/features/public-auth/screens.tsx | Ready |
| AuthSignUp | Auth Sign Up | Member 1 | Authentication | `/sign-up` | admin, owner, member, student, visitor | US-01, US-09 | Desktop 1440 | Default | src/features/public-auth/screens.tsx | Ready |
| AuthSignUpSuccess | Auth Sign Up Success | Member 1 | Authentication | `/sign-up/success` | admin, owner, member, student, visitor | US-01 | Desktop 1440 | Default, Success | src/features/public-auth/screens.tsx | Ready |
| AuthOAuthCallback | Auth OAuth Callback | Member 1 | Authentication | `/oauth/:provider/:state` | admin, owner, member, student, visitor | US-01, US-02 | Desktop 1440 | Connecting, Denied, Link account, Pick role | src/features/public-auth/screens.tsx | Ready |
| AuthForgotPassword | Auth Forgot Password | Member 1 | Authentication | `/forgot-password` | admin, owner, member, student, visitor | US-02 | Desktop 1440 | Default | src/features/public-auth/screens.tsx | Ready |
| AuthResetPassword | Auth Reset Password | Member 1 | Authentication | `/reset-password` | admin, owner, member, student, visitor | US-02 | Desktop 1440 | Default | src/features/public-auth/screens.tsx | Ready |
| AuthVerifyEmail | Auth Verify Email | Member 1 | Authentication | `/verify-email` | admin, owner, member, student, visitor | US-01 | Desktop 1440 | Default | src/features/public-auth/screens.tsx | Ready |
| AuthSignedOut | Auth Signed Out | Member 1 | Authentication | `/signed-out` | admin, owner, member, student, visitor | US-02 | Desktop 1440 | Default | src/features/public-auth/screens.tsx | Ready |
| AuthSessionExpired | Auth Session Expired | Member 1 | Authentication | `/session-expired` | admin, owner, member, student, visitor | US-02 | Desktop 1440 | Default, Error / blocked | src/features/public-auth/screens.tsx | Ready |
| PublicJoinByLink | Public Join By Link | Member 1 | Invitations | `/exam/:code` | admin, owner, member, student, visitor | US-08, US-09 | Desktop 1440 | Default | src/features/public-auth/screens.tsx | Ready |
| PublicJoinByLinkState | Public Join By Link State | Member 1 | Invitations | `/exam/:code/:state` | admin, owner, member, student, visitor | US-08, US-09, US-10 | Desktop 1440 | Expired, Revoked, Approval pending, Approved, Capacity full | src/features/public-auth/screens.tsx | Ready |
| LegalPrivacyPolicy | Legal Privacy Policy | Member 1 | Legal | `/privacy` | admin, owner, member, student, visitor | US-43 | Desktop 1440 | Default | src/features/public-auth/screens.tsx | Ready |
| LegalTermsOfService | Legal Terms Of Service | Member 1 | Legal | `/terms` | admin, owner, member, student, visitor | US-43 | Desktop 1440 | Default | src/features/public-auth/screens.tsx | Ready |
| SystemStatus | System Status | Member 1 | System states | `/status` | admin, owner, member, student, visitor | — | Desktop 1440 | Default | src/features/public-auth/screens.tsx | Ready |
| SystemForbidden | System Forbidden | Member 1 | System states | `/403` | admin, owner, member, student, visitor | US-02 | Desktop 1440 | Default, Error / blocked | src/features/public-auth/screens.tsx | Ready |
| SystemNotFound | System Not Found | Member 1 | System states | `/404` | admin, owner, member, student, visitor | — | Desktop 1440 | Default | src/features/public-auth/screens.tsx | Ready |
| SystemError | System Error | Member 1 | System states | `/500` | admin, owner, member, student, visitor | — | Desktop 1440 | Default | src/features/public-auth/screens.tsx | Ready |
| SystemMaintenance | System Maintenance | Member 1 | System states | `/maintenance` | admin, owner, member, student, visitor | — | Desktop 1440 | Default | src/features/public-auth/screens.tsx | Ready |
| SharedProfile | Profile | Member 1 | Shared account | `/profile` | admin, owner, member, student | US-03, US-42 | Desktop 1440, Mobile 390 | Default | src/features/public-auth/shared.tsx | Ready |
| SharedContacts | Contacts | Member 1 | Shared account | `/contacts` | owner, member, student | US-04 | Desktop 1440, Mobile 390 | Default, Real-time | src/features/public-auth/shared.tsx | Ready |
| SharedContactsEmpty | Contacts Empty | Member 1 | Shared account | `/contacts/empty` | owner, member, student | US-04 | Desktop 1440, Mobile 390 | Default, Empty | src/features/public-auth/shared.tsx | Ready |
| SharedNotifications | Notifications | Member 1 | Notifications | `/notifications` | admin, owner, member, student | US-41 | Desktop 1440, Mobile 390 | Default | src/features/public-auth/shared.tsx | Ready |
| SharedFileManager | File Manager | Member 1 | Shared account | `/files` | admin, owner, member, student | US-42 | Desktop 1440, Mobile 390 | Default, Critical dialog | src/features/public-auth/shared.tsx | Ready |
| SharedHelpPage | Help Page | Member 1 | Shared account | `/help` | admin, owner, member, student | US-43 | Desktop 1440, Mobile 390 | Default | src/features/public-auth/shared.tsx | Ready |
| AdminDashboard | Admin Dashboard | Member 4 | Platform administration | `/admin` |  | US-11 | Desktop 1440 | Default | src/features/admin/screens.tsx | Ready |
| AdminUsersList | Admin Users List | Member 4 | Platform administration | `/admin/users` |  | US-11, US-41 | Desktop 1440 | Default, Drawer | src/features/admin/screens.tsx | Ready |
| AdminUsersListLoading | Admin Users List Loading | Member 4 | Platform administration | `/admin/users/state/loading` |  | US-11 | Desktop 1440 | Default, Loading | src/features/admin/screens.tsx | Ready |
| AdminUsersListEmpty | Admin Users List Empty | Member 4 | Platform administration | `/admin/users/state/empty` |  | US-11 | Desktop 1440 | Default, Empty | src/features/admin/screens.tsx | Ready |
| AdminUserDetail | Admin User Detail | Member 4 | Platform administration | `/admin/users/:id` |  | US-11, US-41 | Desktop 1440 | Default, Critical dialog | src/features/admin/screens.tsx | Ready |
| AdminOrganizationsList | Admin Organizations List | Member 4 | Admin organizations | `/admin/organizations` |  | US-05, US-11 | Desktop 1440 | Default | src/features/admin/screens.tsx | Ready |
| AdminOrganizationDetail | Admin Organization Detail | Member 4 | Admin organizations | `/admin/organizations/:id` |  | US-05, US-06 | Desktop 1440 | Default | src/features/admin/screens.tsx | Ready |
| AdminPlatformStatistics | Admin Platform Statistics | Member 4 | Platform administration | `/admin/statistics` |  | US-40 | Desktop 1440 | Default | src/features/admin/screens.tsx | Ready |
| AdminAuditActivity | Admin Audit Activity | Member 4 | Platform administration | `/admin/audit` |  | US-11, US-41 | Desktop 1440 | Default | src/features/admin/screens.tsx | Ready |
| AdminExamsList | Admin Exams List | Member 4 | Platform administration | `/admin/exams` |  | US-20 | Desktop 1440 | Default | src/features/admin/screens.tsx | Ready |
| AdminActiveSessions | Admin Active Sessions | Member 4 | Platform administration | `/admin/sessions` |  | US-30 | Desktop 1440 | Default, Critical dialog | src/features/admin/screens.tsx | Ready |
| AdminIntegrity | Admin Integrity | Member 4 | Platform administration | `/admin/integrity` |  | US-31, US-37 | Desktop 1440 | Default | src/features/admin/screens.tsx | Ready |
| AdminSettings | Admin Settings | Member 4 | Platform administration | `/admin/settings` |  | — | Desktop 1440 | Default | src/features/admin/screens.tsx | Ready |
| TeacherDashboard | Teacher Dashboard | Member 2 | Dashboard | `/teacher` |  | US-21, US-30 | Desktop 1440 | Default, Real-time | src/features/teacher-organization/workspace.tsx | Ready |
| TeacherDashboardEmpty | Teacher Dashboard Empty | Member 2 | Dashboard | `/teacher/state/empty` |  | US-05 | Desktop 1440 | Default, Empty | src/features/teacher-organization/workspace.tsx | Ready |
| TeacherOnboarding | Teacher Onboarding | Member 2 | Application | `/teacher/onboarding` |  | US-05 | Desktop 1440 | Default | src/features/teacher-organization/workspace.tsx | Ready |
| TeacherOrganizationSettings | Teacher Organization Settings | Member 1 | Organizations | `/teacher/organization` |  | US-05, US-06 | Desktop 1440 | Default, Error / blocked | src/features/teacher-organization/workspace.tsx | Ready |
| TeacherOrganizationMembers | Teacher Organization Members | Member 1 | Organizations | `/teacher/organization/members` |  | US-05, US-06, US-41 | Desktop 1440 | Default, Critical dialog | src/features/teacher-organization/workspace.tsx | Ready |
| TeacherExamsIndex | Teacher Exams Index | Member 2 | Examinations | `/teacher/exams` |  | US-20 | Desktop 1440 | Default | src/features/teacher-organization/workspace.tsx | Ready |
| TeacherExamsIndexEmptyResults | Teacher Exams Index Empty Results | Member 3 | Results | `/teacher/exams/state/empty-results` |  | US-20 | Desktop 1440 | Default, Empty | src/features/teacher-organization/workspace.tsx | Ready |
| TeacherQuestionBank | Teacher Question Bank | Member 2 | Exam builder | `/teacher/questions` |  | US-20 | Desktop 1440 | Default | src/features/teacher-organization/workspace.tsx | Ready |
| TeacherInvitationsIndex | Teacher Invitations Index | Member 1 | Invitations | `/teacher/invitations` |  | US-10 | Desktop 1440 | Default | src/features/teacher-organization/workspace.tsx | Ready |
| TeacherLiveSessions | Teacher Live Sessions | Member 2 | Live exam | `/teacher/live` |  | US-30 | Desktop 1440 | Default | src/features/teacher-organization/workspace.tsx | Ready |
| TeacherGradingIndex | Teacher Grading Index | Member 3 | Grading | `/teacher/grading` |  | US-34 | Desktop 1440 | Default | src/features/teacher-organization/workspace.tsx | Ready |
| TeacherIntegrityIndex | Teacher Integrity Index | Member 4 | Integrity | `/teacher/integrity` |  | US-37 | Desktop 1440 | Default | src/features/teacher-organization/workspace.tsx | Ready |
| TeacherResultsIndex | Teacher Results Index | Member 3 | Results | `/teacher/results` |  | US-38 | Desktop 1440 | Default | src/features/teacher-organization/workspace.tsx | Ready |
| TeacherAnalyticsIndex | Teacher Analytics Index | Member 3 | Analytics & exports | `/teacher/analytics` |  | US-40 | Desktop 1440 | Default | src/features/teacher-organization/workspace.tsx | Ready |
| TeacherExamWizard | Teacher Exam Wizard | Member 2 | Exam builder | `/teacher/exams/new` |  | US-17 | Desktop 1440 | Default | src/features/teacher-organization/wizard.tsx | Ready |
| TeacherExamWizardStep | Teacher Exam Wizard Step | Member 2 | Exam builder | `/teacher/exams/new/:step` |  | US-12, US-13, US-14, US-15, US-16, US-17, US-18, US-19, US-42 | Desktop 1440 | Basics, Add-question method, CSV / DOCX upload, Parsing progress, Import preview, Manual question editor, Schedule, Delivery, Security, Location, Results visibility, Review and publish, Publication success | src/features/teacher-organization/wizard.tsx | Ready |
| TeacherImportPreviewHasErrors | Teacher Import Preview Has Errors | Member 3 | Question import | `/teacher/exams/new/preview/has-errors` |  | US-12, US-15 | Desktop 1440 | OK question, Check question, Error question, Inline editing, AI answer-key confirmation | src/features/teacher-organization/wizard.tsx | Ready |
| TeacherImportUploadQueued | Teacher Import Upload Queued | Member 3 | Question import | `/teacher/exams/new/upload/queued` |  | US-13 | Desktop 1440 | AI parsing queued | src/features/teacher-organization/wizard.tsx | Ready |
| TeacherExamOverview | Teacher Exam Overview | Member 2 | Examinations | `/teacher/exams/:id` |  | US-19 | Desktop 1440 | Default | src/features/teacher-organization/exam.tsx | Ready |
| TeacherExamInvitations | Teacher Exam Invitations | Member 1 | Invitations | `/teacher/exams/:id/invitations` |  | US-07, US-08, US-10, US-41 | Desktop 1440 | Default, Critical dialog | src/features/teacher-organization/exam.tsx | Ready |
| TeacherExamInvitationsEmpty | Teacher Exam Invitations Empty | Member 1 | Invitations | `/teacher/exams/:id/invitations/empty` |  | US-07 | Desktop 1440 | Default, Empty | src/features/teacher-organization/exam.tsx | Ready |
| TeacherLiveMonitor | Teacher Live Monitor | Member 2 | Live exam | `/teacher/exams/:id/monitor` |  | US-30, US-31, US-33 | Desktop 1440 | Live table, Student detail drawer, Teacher message, Add time, Lock, Unlock, Force submit, Manual admission, End examination confirmation | src/features/exam-session/screens.tsx | Ready |
| TeacherLiveMonitorEmpty | Teacher Live Monitor Empty | Member 2 | Live exam | `/teacher/exams/:id/monitor/empty` |  | US-30 | Desktop 1440 | Default, Empty | src/features/exam-session/screens.tsx | Ready |
| TeacherLiveMonitorConnectionLost | Teacher Live Monitor Connection Lost | Member 2 | Live exam | `/teacher/exams/:id/monitor/connection-lost` |  | US-30 | Desktop 1440 | Default, Real-time, Error / blocked | src/features/exam-session/screens.tsx | Ready |
| TeacherProjectorRoomCode | Teacher Projector Room Code | Member 2 | Live exam | `/teacher/exams/:id/projector` |  | US-32 | Desktop 1440 | Default, Real-time | src/features/exam-session/screens.tsx | Ready |
| TeacherGradingOverview | Teacher Grading Overview | Member 3 | Grading | `/teacher/exams/:id/grading` |  | US-34, US-35 | Desktop 1440 | Default | src/features/review-analytics/screens.tsx | Ready |
| TeacherQcmSummary | Teacher QCM Summary | Member 3 | Grading | `/teacher/exams/:id/grading/qcm` |  | US-34 | Desktop 1440 | Default | src/features/review-analytics/screens.tsx | Ready |
| TeacherShortAnswerReview | Teacher Short Answer Review | Member 3 | Grading | `/teacher/exams/:id/grading/short` |  | US-35 | Desktop 1440 | Default, AI suggested score, Streamed AI reason, High confidence, Low confidence, Score override | src/features/review-analytics/screens.tsx | Ready |
| TeacherShortAnswerReviewAiDown | Teacher Short Answer Review Ai Down | Member 3 | Grading | `/teacher/exams/:id/grading/short/ai-down` |  | US-35 | Desktop 1440 | Default, Error / blocked | src/features/review-analytics/screens.tsx | Ready |
| TeacherSimilarAnswers | Teacher Similar Answers | Member 3 | Grading | `/teacher/exams/:id/grading/similar` |  | US-36 | Desktop 1440 | Default | src/features/review-analytics/screens.tsx | Ready |
| TeacherIntegrityReport | Teacher Integrity Report | Member 4 | Integrity | `/teacher/exams/:id/integrity/:student` |  | US-31, US-37 | Desktop 1440 | Default | src/features/review-analytics/screens.tsx | Ready |
| TeacherResultsPublication | Teacher Results Publication | Member 3 | Results | `/teacher/exams/:id/results` |  | US-38, US-41 | Desktop 1440 | Default, Critical dialog | src/features/review-analytics/screens.tsx | Ready |
| TeacherResultsPublicationBlocked | Teacher Results Publication Blocked | Member 3 | Results | `/teacher/exams/:id/results/blocked` |  | US-38 | Desktop 1440 | Default, Error / blocked | src/features/review-analytics/screens.tsx | Ready |
| TeacherExamAnalytics | Teacher Exam Analytics | Member 3 | Analytics & exports | `/teacher/exams/:id/analytics` |  | US-40 | Desktop 1440 | Default, Filtered, Export progress, Export success, Export failure | src/features/review-analytics/screens.tsx | Ready |
| StudentDashboard | Student Dashboard | Member 2 | Dashboard | `/student` |  | US-21 | Desktop 1440 | Default | src/features/student/screens.tsx | Ready |
| StudentDashboardEmpty | Student Dashboard Empty | Member 2 | Dashboard | `/student/state/empty` |  | US-21 | Desktop 1440 | Default, Empty | src/features/student/screens.tsx | Ready |
| StudentInProgress | Student In Progress | Member 2 | Application | `/student/in-progress` |  | US-27 | Desktop 1440 | Default | src/features/student/screens.tsx | Ready |
| StudentResultsList | Student Results List | Member 3 | Results | `/student/results` |  | US-39 | Desktop 1440 | Default | src/features/student/screens.tsx | Ready |
| StudentResultPending | Student Result Pending | Member 3 | Results | `/student/results/:id/pending` |  | US-39 | Desktop 1440 | Default | src/features/student/screens.tsx | Ready |
| StudentResultNotPublished | Student Result Not Published | Member 3 | Results | `/student/results/:id/not-published` |  | US-39 | Desktop 1440 | Default | src/features/student/screens.tsx | Ready |
| StudentResultDetail | Student Result Detail | Member 3 | Results | `/student/results/:id` |  | US-39 | Desktop 1440 | Default | src/features/student/screens.tsx | Ready |
| StudentNotifications | Student Notifications | Member 2 | Notifications | `/student/notifications` |  | US-38, US-41 | Desktop 1440 | Default | src/features/student/screens.tsx | Ready |
| StudentExamDetails | Student Exam Details | Member 2 | Student exams | `/student/exams/:id` |  | US-21 | Desktop 1440 | Default | src/features/student/screens.tsx | Ready |
| StudentExamCancelled | Student Exam Cancelled | Member 2 | Student exams | `/student/exams/:id/cancelled` |  | US-21 | Desktop 1440 | Default, Error / blocked | src/features/student/screens.tsx | Ready |
| StudentLobby | Student Lobby | Member 4 | Security & location | `/student/exams/:id/lobby` |  | US-22 | Desktop 1440 | Default | src/features/student/screens.tsx | Ready |
| StudentLobbyFailed | Student Lobby Failed | Member 4 | Security & location | `/student/exams/:id/lobby/failed` |  | US-22 | Desktop 1440 | Default, Error / blocked | src/features/student/screens.tsx | Ready |
| StudentLocationCheck | Student Location Check | Member 4 | Security & location | `/student/exams/:id/location/:state` |  | US-23, US-33 | Desktop 1440 | Checking, Permission denied, Outside area, Invalid room code, Network mismatch, Manual admission, Passed | src/features/student/screens.tsx | Ready |
| StudentWaitingRoom | Student Waiting Room | Member 2 | Exam session | `/student/exams/:id/waiting` |  | US-24, US-26 | Desktop 1440 | Default, Real-time | src/features/student/screens.tsx | Ready |
| StudentSecureExam | Student Secure Exam | Member 2 | Exam session | `/student/exam/:id/session/:state` |  | US-24, US-25, US-26, US-27, US-28, US-29, US-33 | Desktop 1440 | Single choice, Multiple choice, Short answer, Final submission, Time-up submission, Reconnecting, Refresh recovery, Second session, Fullscreen exit warning, Rule warning, Attempt locked, Unlocked, Force submitted, Teacher message, Time added, Privacy overlay, Desktop only, Submitted | src/features/exam-session/screens.tsx | Ready |
| ProductMap | Product Map | Member 4 | Product documentation | `/product-map` | admin, owner, member, student, visitor | — | Desktop 1440 | Default | src/features/product-map/screens.tsx | Ready |
| ProductMapFlows | Product Map Flows | Member 4 | Product documentation | `/product-map/flows` | admin, owner, member, student, visitor | — | Desktop 1440 | Default | src/features/product-map/screens.tsx | Ready |
| ProductMapFoundations | Product Map Foundations | Member 4 | Product documentation | `/product-map/foundations` | admin, owner, member, student, visitor | — | Desktop 1440 | Default | src/features/product-map/screens.tsx | Ready |
| DeveloperHandoff | Developer Handoff Catalog | Member 4 | Product documentation | `/developer-handoff` | admin, owner, member, student, visitor | — | Desktop 1440, Mobile 390 | Default | src/features/developer-handoff/screens.tsx | Ready |
