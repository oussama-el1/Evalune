import { lazy, Suspense, type ComponentType } from 'react'
import type { Role } from './lib/store'
import * as PA from './features/public-auth/screens'
import * as SH from './features/public-auth/shared'
import * as AD from './features/admin/screens'
import * as TW from './features/teacher-organization/workspace'
import * as WZ from './features/teacher-organization/wizard'
import * as EX from './features/teacher-organization/exam'
import * as ST from './features/student/screens'
import * as SE from './features/exam-session/screens'
import * as RA from './features/review-analytics/screens'
import * as PM from './features/product-map/screens'

export type Area = 'public-auth' | 'admin' | 'teacher-organization' | 'student' | 'exam-session' | 'review-analytics' | 'product-map'
export type Responsive = 'desktop-1440' | 'desktop+mobile-390' | 'desktop-chrome-only' | 'projector'
export type ScreenEntry = { id: string; path: string; component: ComponentType; roles: Role[] | 'all'; stories: string[]; interactions: string[]; responsive: Responsive; area: Area; shell?: 'role' }

const T: Role[] = ['owner', 'member']; const S: Role[] = ['student']; const A: Role[] = ['admin']; const V: Role[] = ['visitor']
const D = 'desktop+mobile-390' as const, W = 'desktop-1440' as const
const e = (id: string, path: string, component: ComponentType, roles: ScreenEntry['roles'], area: Area, stories: string[], interactions: string[], responsive: Responsive = W, shell?: 'role'): ScreenEntry => ({ id, path, component, roles, area, stories, interactions, responsive, shell })
const DeveloperHandoff = lazy(() => import('./features/developer-handoff/screens'))
const DeveloperHandoffRoute = () => <Suspense fallback={<div role="status" className="min-h-screen bg-canvas p-8 text-muted">Loading developer handoff…</div>}><DeveloperHandoff /></Suspense>

export const screenManifest: ScreenEntry[] = [
  // public-auth
  e('PublicWelcome', '/', PA.PublicWelcome, 'all', 'public-auth', ['US-43'], ['Sign in', 'Sign up', 'Join with code'], D),
  e('AuthSignIn', '/sign-in', () => <PA.AuthSignIn />, 'all', 'public-auth', ['US-02'], ['Email/password', 'Google', '42', 'Validation'], D),
  e('AuthSignInInvalid', '/sign-in/invalid', () => <PA.AuthSignIn state="invalid" />, 'all', 'public-auth', ['US-02'], ['Invalid credentials state'], D),
  e('AuthSignInLocked', '/sign-in/locked', () => <PA.AuthSignIn state="locked" />, 'all', 'public-auth', ['US-02'], ['Locked account state'], D),
  e('AuthSignInNetwork', '/sign-in/network', () => <PA.AuthSignIn state="network" />, 'all', 'public-auth', ['US-02'], ['Network error state'], D),
  e('AuthSignUp', '/sign-up', () => <PA.AuthSignUp />, 'all', 'public-auth', ['US-01', 'US-09'], ['Create account', 'Prefilled invite email', 'Password rules'], D),
  e('AuthSignUpSuccess', '/sign-up/success', () => <PA.AuthSignUp state="success" />, 'all', 'public-auth', ['US-01'], ['Check inbox'], D),
  e('AuthOAuthCallback', '/oauth/:provider/:state', PA.AuthOAuthCallback, 'all', 'public-auth', ['US-01', 'US-02'], ['Connecting', 'Denied', 'Link account', 'Pick role'], D),
  e('AuthForgotPassword', '/forgot-password', PA.AuthForgotPassword, 'all', 'public-auth', ['US-02'], ['Send reset link'], D),
  e('AuthResetPassword', '/reset-password', PA.AuthResetPassword, 'all', 'public-auth', ['US-02'], ['Set new password'], D),
  e('AuthVerifyEmail', '/verify-email', PA.AuthVerifyEmail, 'all', 'public-auth', ['US-01'], ['Continue to sign in'], D),
  e('AuthSignedOut', '/signed-out', PA.AuthSignedOut, 'all', 'public-auth', ['US-02'], ['Sign in again'], D),
  e('AuthSessionExpired', '/session-expired', PA.AuthSessionExpired, 'all', 'public-auth', ['US-02'], ['Sign in'], D),
  e('PublicJoinByLink', '/exam/:code', PA.PublicJoinByLink, 'all', 'public-auth', ['US-08', 'US-09'], ['Join', 'Request approval'], D),
  e('PublicJoinByLinkState', '/exam/:code/:state', PA.PublicJoinByLink, 'all', 'public-auth', ['US-08', 'US-09', 'US-10'], ['Expired', 'Revoked', 'Pending', 'Approved', 'Full'], D),
  e('LegalPrivacyPolicy', '/privacy', PA.LegalPrivacyPolicy, 'all', 'public-auth', ['US-43'], ['Read sections'], D),
  e('LegalTermsOfService', '/terms', PA.LegalTermsOfService, 'all', 'public-auth', ['US-43'], ['Read sections'], D),
  e('SystemStatus', '/status', PA.SystemStatus, 'all', 'public-auth', [], ['View services'], D),
  e('SystemForbidden', '/403', PA.SystemForbidden, 'all', 'public-auth', ['US-02'], ['Go to dashboard'], D),
  e('SystemNotFound', '/404', PA.SystemNotFound, 'all', 'public-auth', [], ['Go home'], D),
  e('SystemError', '/500', PA.SystemError, 'all', 'public-auth', [], ['Retry'], D),
  e('SystemMaintenance', '/maintenance', PA.SystemMaintenance, 'all', 'public-auth', [], ['View status'], D),
  // shared account
  e('SharedProfile', '/profile', SH.SharedProfile, ['admin', 'owner', 'member', 'student'], 'public-auth', ['US-03', 'US-42'], ['Upload avatar', 'Edit details', 'Sign out'], D, 'role'),
  e('SharedContacts', '/contacts', () => <SH.SharedContacts />, ['owner', 'member', 'student'], 'public-auth', ['US-04'], ['Live presence', 'Search'], D, 'role'),
  e('SharedContactsEmpty', '/contacts/empty', () => <SH.SharedContacts empty />, ['owner', 'member', 'student'], 'public-auth', ['US-04'], ['Empty state'], D, 'role'),
  e('SharedNotifications', '/notifications', SH.SharedNotifications, ['admin', 'owner', 'member', 'student'], 'public-auth', ['US-41'], ['Mark read', 'Open target'], D, 'role'),
  e('SharedHelpPage', '/help', SH.SharedHelpPage, ['admin', 'owner', 'member', 'student'], 'public-auth', ['US-43'], ['Read guides'], D, 'role'),
  // admin
  e('AdminDashboard', '/admin', AD.AdminDashboard, A, 'admin', ['US-11'], ['KPIs', 'Jump to queues']),
  e('AdminUsersList', '/admin/users', () => <AD.AdminUsersList />, A, 'admin', ['US-11', 'US-41'], ['Filter', 'Sort', 'Bulk select', 'Paginate', 'Drawer']),
  e('AdminUsersListLoading', '/admin/users/state/loading', () => <AD.AdminUsersList state="loading" />, A, 'admin', ['US-11'], ['Skeleton']),
  e('AdminUsersListEmpty', '/admin/users/state/empty', () => <AD.AdminUsersList state="empty" />, A, 'admin', ['US-11'], ['Empty filter']),
  e('AdminUserDetail', '/admin/users/:id', AD.AdminUserDetail, A, 'admin', ['US-11', 'US-41'], ['Change role', 'Suspend', 'Delete', 'View audit']),
  e('AdminOrganizationsList', '/admin/organizations', AD.AdminOrganizationsList, A, 'admin', ['US-05', 'US-11'], ['Search', 'Open org']),
  e('AdminOrganizationDetail', '/admin/organizations/:id', AD.AdminOrganizationDetail, A, 'admin', ['US-05', 'US-06'], ['Members', 'Suspend org']),
  e('AdminPlatformStatistics', '/admin/statistics', AD.AdminPlatformStatistics, A, 'admin', ['US-40'], ['Charts']),
  e('AdminAuditActivity', '/admin/audit', AD.AdminAuditActivity, A, 'admin', ['US-11', 'US-41'], ['Filter audit']),
  e('AdminExamsList', '/admin/exams', AD.AdminExamsList, A, 'admin', ['US-20'], ['Filter exams']),
  e('AdminActiveSessions', '/admin/sessions', AD.AdminActiveSessions, A, 'admin', ['US-30'], ['Revoke session']),
  e('AdminIntegrity', '/admin/integrity', AD.AdminIntegrity, A, 'admin', ['US-31', 'US-37'], ['Review escalations']),
  e('AdminSettings', '/admin/settings', AD.AdminSettings, A, 'admin', [], ['Toggle providers', 'Retention']),
  // teacher
  e('TeacherDashboard', '/teacher', () => <TW.TeacherDashboard />, T, 'teacher-organization', ['US-21', 'US-30'], ['Live module', 'Quick create']),
  e('TeacherDashboardEmpty', '/teacher/state/empty', () => <TW.TeacherDashboard state="empty" />, T, 'teacher-organization', ['US-05'], ['Empty onboarding']),
  e('TeacherOnboarding', '/teacher/onboarding', TW.TeacherOnboarding, T, 'teacher-organization', ['US-05'], ['Create organization', 'Invite teachers']),
  e('TeacherOrganizationSettings', '/teacher/organization', TW.TeacherOrganizationSettings, T, 'teacher-organization', ['US-05', 'US-06'], ['Edit org', 'Transfer ownership', 'Permission denied for members']),
  e('TeacherOrganizationMembers', '/teacher/organization/members', TW.TeacherOrganizationMembers, T, 'teacher-organization', ['US-05', 'US-06', 'US-41'], ['Invite teacher', 'Change role', 'Remove']),
  e('TeacherExamsIndex', '/teacher/exams', () => <TW.TeacherExamsIndex />, T, 'teacher-organization', ['US-20'], ['Search', 'Filter', 'Sort', 'Paginate']),
  e('TeacherExamsIndexEmptyResults', '/teacher/exams/state/empty-results', () => <TW.TeacherExamsIndex state="empty-results" />, T, 'teacher-organization', ['US-20'], ['No results']),
  e('TeacherQuestionBank', '/teacher/questions', TW.TeacherQuestionBank, T, 'teacher-organization', ['US-20'], ['Search', 'Filter by tag']),
  e('TeacherInvitationsIndex', '/teacher/invitations', TW.TeacherInvitationsIndex, T, 'teacher-organization', ['US-10'], ['Open exam invitations']),
  e('TeacherLiveSessions', '/teacher/live', TW.TeacherLiveSessions, T, 'exam-session', ['US-30'], ['Open monitor']),
  e('TeacherGradingIndex', '/teacher/grading', TW.TeacherGradingIndex, T, 'review-analytics', ['US-34'], ['Open grading']),
  e('TeacherIntegrityIndex', '/teacher/integrity', TW.TeacherIntegrityIndex, T, 'review-analytics', ['US-37'], ['Open report']),
  e('TeacherResultsIndex', '/teacher/results', TW.TeacherResultsIndex, T, 'review-analytics', ['US-38'], ['Open results']),
  e('TeacherAnalyticsIndex', '/teacher/analytics', TW.TeacherAnalyticsIndex, T, 'review-analytics', ['US-40'], ['Open analytics']),
  e('TeacherExamWizard', '/teacher/exams/new', WZ.TeacherExamWizardBasics, T, 'teacher-organization', ['US-17'], ['Start builder']),
  e('TeacherExamWizardStep', '/teacher/exams/new/:step', WZ.TeacherExamWizardRouter, T, 'teacher-organization', ['US-12', 'US-13', 'US-14', 'US-15', 'US-16', 'US-17', 'US-18', 'US-19', 'US-42'], ['Stepper', 'Save draft', 'Leave guard', 'Publish']),
  e('TeacherImportPreviewHasErrors', '/teacher/exams/new/preview/has-errors', () => <WZ.TeacherImportPreview state="has-errors" />, T, 'teacher-organization', ['US-12', 'US-15'], ['Error filter preselected']),
  e('TeacherImportUploadQueued', '/teacher/exams/new/upload/queued', () => <WZ.TeacherImportUpload state="queued" />, T, 'teacher-organization', ['US-13'], ['AI queued']),
  e('TeacherExamOverview', '/teacher/exams/:id', EX.TeacherExamOverview, T, 'teacher-organization', ['US-19'], ['Tabs', 'Duplicate', 'Copy link']),
  e('TeacherExamInvitations', '/teacher/exams/:id/invitations', () => <EX.TeacherExamInvitations />, T, 'teacher-organization', ['US-07', 'US-08', 'US-10', 'US-41'], ['Paste emails', 'Open link', 'Approve/deny', 'Resend/revoke'], D),
  e('TeacherExamInvitationsEmpty', '/teacher/exams/:id/invitations/empty', () => <EX.TeacherExamInvitations state="empty" />, T, 'teacher-organization', ['US-07'], ['Empty state'], D),
  e('TeacherLiveMonitor', '/teacher/exams/:id/monitor', () => <SE.TeacherLiveMonitor />, T, 'exam-session', ['US-30', 'US-31', 'US-33'], ['Live table', 'Drawer', 'Unlock', 'Force submit', 'Add time', 'Message', 'End exam']),
  e('TeacherLiveMonitorEmpty', '/teacher/exams/:id/monitor/empty', () => <SE.TeacherLiveMonitor state="empty" />, T, 'exam-session', ['US-30'], ['No joiners']),
  e('TeacherLiveMonitorConnectionLost', '/teacher/exams/:id/monitor/connection-lost', () => <SE.TeacherLiveMonitor state="connection-lost" />, T, 'exam-session', ['US-30'], ['Reconnect']),
  e('TeacherProjectorRoomCode', '/teacher/exams/:id/projector', SE.TeacherProjectorRoomCode, T, 'exam-session', ['US-32'], ['60 s countdown', 'Hide code', 'Fullscreen'], 'projector'),
  e('TeacherGradingOverview', '/teacher/exams/:id/grading', RA.TeacherGradingOverview, T, 'review-analytics', ['US-34', 'US-35'], ['Queues']),
  e('TeacherQcmSummary', '/teacher/exams/:id/grading/qcm', RA.TeacherQcmSummary, T, 'review-analytics', ['US-34'], ['Answer-key fix', 'Regrade']),
  e('TeacherShortAnswerReview', '/teacher/exams/:id/grading/short', () => <RA.TeacherShortAnswerReview />, T, 'review-analytics', ['US-35'], ['Accept', 'Override', 'Shortcuts', 'Streamed reason']),
  e('TeacherShortAnswerReviewAiDown', '/teacher/exams/:id/grading/short/ai-down', () => <RA.TeacherShortAnswerReview state="ai-down" />, T, 'review-analytics', ['US-35'], ['Manual grading']),
  e('TeacherSimilarAnswers', '/teacher/exams/:id/grading/similar', RA.TeacherSimilarAnswers, T, 'review-analytics', ['US-36'], ['Side by side', 'Dismiss', 'Escalate']),
  e('TeacherIntegrityReport', '/teacher/exams/:id/integrity/:student', RA.TeacherIntegrityReport, T, 'review-analytics', ['US-31', 'US-37'], ['Timeline', 'Accept/penalty/cancel with comment']),
  e('TeacherResultsPublication', '/teacher/exams/:id/results', () => <RA.TeacherResultsPublication />, T, 'review-analytics', ['US-38', 'US-41'], ['Checklist', 'Notification preview', 'Publish'], D),
  e('TeacherResultsPublicationBlocked', '/teacher/exams/:id/results/blocked', () => <RA.TeacherResultsPublication state="blocked" />, T, 'review-analytics', ['US-38'], ['Blocked until graded'], D),
  e('TeacherExamAnalytics', '/teacher/exams/:id/analytics', RA.TeacherExamAnalytics, T, 'review-analytics', ['US-40'], ['Charts', 'Export PDF/CSV/JSON/XML']),
  // student
  e('StudentDashboard', '/student', () => <ST.StudentDashboard />, S, 'student', ['US-21'], ['Tabs', 'Resume'], D),
  e('StudentDashboardEmpty', '/student/state/empty', () => <ST.StudentDashboard state="empty" />, S, 'student', ['US-21'], ['Empty'], D),
  e('StudentInProgress', '/student/in-progress', ST.StudentInProgress, S, 'student', ['US-27'], ['Resume'], D),
  e('StudentResultsList', '/student/results', ST.StudentResultsList, S, 'student', ['US-39'], ['Open result'], D),
  e('StudentResultPending', '/student/results/:id/pending', () => <ST.StudentResultPending />, S, 'student', ['US-39'], ['Awaiting'], D),
  e('StudentResultNotPublished', '/student/results/:id/not-published', () => <ST.StudentResultPending state="not-published" />, S, 'student', ['US-39'], ['Hidden result'], D),
  e('StudentResultDetail', '/student/results/:id', ST.StudentResultDetail, S, 'student', ['US-39'], ['Per-question correction', 'Download PDF'], D),
  e('StudentNotifications', '/student/notifications', ST.StudentNotifications, S, 'student', ['US-38', 'US-41'], ['Mark read', 'Open'], D),
  e('StudentExamDetails', '/student/exams/:id', () => <ST.StudentExamDetails />, S, 'student', ['US-21'], ['Go to lobby'], D),
  e('StudentExamCancelled', '/student/exams/:id/cancelled', () => <ST.StudentExamDetails state="cancelled" />, S, 'student', ['US-21'], ['Cancelled notice'], D),
  e('StudentLobby', '/student/exams/:id/lobby', () => <ST.StudentLobby />, S, 'student', ['US-22'], ['System checks', 'Accept rules']),
  e('StudentLobbyFailed', '/student/exams/:id/lobby/failed', () => <ST.StudentLobby state="failed" />, S, 'student', ['US-22'], ['Fix and retry']),
  e('StudentLocationCheck', '/student/exams/:id/location/:state', ST.StudentLocationCheck, S, 'student', ['US-23', 'US-33'], ['Permission', 'Outside', 'Wrong network', 'Manual admit', 'Room code']),
  e('StudentWaitingRoom', '/student/exams/:id/waiting', ST.StudentWaitingRoom, S, 'student', ['US-24', 'US-26'], ['Countdown', 'Enter fullscreen']),
  e('StudentSecureExam', '/student/exam/:id/session/:state', SE.StudentSecureExam, S, 'exam-session', ['US-24', 'US-25', 'US-26', 'US-27', 'US-28', 'US-29', 'US-33'], ['Answer', 'Flag', 'Navigate', 'Submit', 'Overlays'], 'desktop-chrome-only'),
  // product map
  e('ProductMap', '/product-map', PM.ProductMap, 'all', 'product-map', [], ['Role switch', 'Sitemap', 'Route matrix', 'Coverage']),
  e('ProductMapFlows', '/product-map/flows', PM.ProductMapFlows, 'all', 'product-map', [], ['Launch flows']),
  e('ProductMapFoundations', '/product-map/foundations', PM.ProductMapFoundations, 'all', 'product-map', [], ['Tokens', 'Logo', 'Icons', 'Type', 'Navigation variants']),
  ...(import.meta.env.DEV && import.meta.env.MODE !== 'production' ? [
    e('SharedFileManager', '/files', SH.SharedFileManager, ['admin', 'owner', 'member', 'student'], 'public-auth', ['US-42'], ['Upload', 'Delete', 'Preview'], D, 'role'),
  ] : []),
  e('DeveloperHandoff', '/developer-handoff', DeveloperHandoffRoute, 'all', 'product-map', [], ['Search', 'Filter', 'Open real screen'], D),
]

export const stories: [string, string][] = [
  ['US-01', 'Sign up with email and password'], ['US-02', 'Login, logout, protected routes'], ['US-03', 'Profile and avatar'], ['US-04', 'Contacts with live online status'], ['US-05', 'Create organization, invite teachers'], ['US-06', 'Owner changes or removes members'], ['US-07', 'Invite students by email list'], ['US-08', 'Open link with optional approval'], ['US-09', 'Join from link with prefilled email'], ['US-10', 'Invitation lifecycle, resend, revoke'], ['US-11', 'Admin manages users and roles'],
  ['US-12', 'CSV import with OK/Check/Error'], ['US-13', 'DOCX template and assisted import'], ['US-14', 'Template downloads'], ['US-15', 'Edit, delete, add in preview with explicit save'], ['US-16', 'Manual question editor'], ['US-17', 'Exam type, window, delivery, security, results'], ['US-18', 'On-site map, IP, room code'], ['US-19', 'Publish and get active link'], ['US-20', 'Search, filter, sort, paginate'],
  ['US-21', 'Upcoming-exam dashboard'], ['US-22', 'System checks with pass/fail/fix'], ['US-23', 'Location gate with clear failure reason'], ['US-24', 'Fullscreen start and personal order'], ['US-25', 'Server-confirmed autosave'], ['US-26', 'Server countdown'], ['US-27', 'Reconnect and refresh recovery'], ['US-28', 'Rule warning and warnings remaining'], ['US-29', 'Final submission'],
  ['US-30', 'Live student status and progress'], ['US-31', 'Live integrity alerts'], ['US-32', 'Rotating projector room code'], ['US-33', 'Message, add time, lock, unlock, force submit, admit'],
  ['US-34', 'Instant QCM grading'], ['US-35', 'Assisted short-answer review'], ['US-36', 'Side-by-side similar answers'], ['US-37', 'Integrity timeline and decision'], ['US-38', 'Publish results, notify students'], ['US-39', 'Results only after publication'], ['US-40', 'Analytics with filters and export'],
  ['US-41', 'Toast plus notification-centre entry'], ['US-42', 'Validated uploads'], ['US-43', 'Privacy Policy and Terms in footers'],
]
