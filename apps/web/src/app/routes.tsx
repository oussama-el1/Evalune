import { Navigate, useParams, type RouteObject } from 'react-router'
import { examStepPath } from '@/features/exam-settings/exam-builder-steps'
import { PublicLayout } from '@/components/PublicLayout'
import { integrityReviewPath } from '@/components/exam/exam-tabs'
import { AppLayout } from '@/components/shell/AppLayout'
import { ComingSoonPage } from '@/components/shell/ComingSoonPage'
import { comingSoonRoutes } from '@/components/shell/navigation'
import { ProfilePage } from '@/features/account/ProfilePage'
import { ExamBuilderPage, examBuilderRoutes } from '@/features/exam-settings/ExamBuilderPage'
import { QuestionEditorPage } from '@/features/question-editor/QuestionEditorPage'
import { TeacherQuestionBankPage } from '@/features/search/question-bank/TeacherQuestionBankPage'
import { NotificationsPage } from '@/features/notifications/NotificationsPage'
import { ContactsPage } from '@/features/contacts/ContactsPage'
import { AcceptInvitationPage } from '@/features/organizations/AcceptInvitationPage'
import { JoinExamPage } from '@/features/invitations/JoinExamPage'
import { ExamInvitationsPage } from '@/features/invitations/ExamInvitationsPage'
import { TeacherInvitationsIndex } from '@/features/invitations/TeacherInvitationsIndex'
import { TeacherDashboard } from '@/features/search/teacher-dashboard/TeacherDashboard'
import { ExamOverviewPage, ExamPublicationSuccessPage } from '@/features/exam-settings/ExamOverviewPage'
import { MembersPage } from '@/features/organizations/MembersPage'
import { SettingsPage } from '@/features/organizations/SettingsPage'
import { OnboardingPage } from '@/features/organizations/OnboardingPage'
import { AuthLayout } from '@/features/auth/AuthLayout'
import { ChooseRolePage } from '@/features/auth/ChooseRolePage'
import { StudentDashboardPage } from '@/features/live-exam/StudentDashboardPage'
import { StudentExamDetailsPage } from '@/features/live-exam/StudentExamDetailsPage'
import { StudentWaitingRoom } from '@/features/live-exam/StudentWaitingRoom'
import { StudentExamSession } from '@/features/live-exam/StudentExamSession'
import { StudentSecureExam } from '@/features/live-exam/StudentSecureExam'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
import { OAuthCallbackPage } from '@/features/auth/OAuthCallbackPage'
import { RequireSession } from '@/features/auth/RequireSession'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'
import { SessionExpiredPage, SignedOutPage } from '@/features/auth/SignedOutPages'
import { SignInPage } from '@/features/auth/SignInPage'
import { SignUpPage } from '@/features/auth/SignUpPage'
import { VerifyEmailPage } from '@/features/auth/VerifyEmailPage'
import { HelpPage } from '@/features/public/HelpPage'
import { PrivacyPolicyPage, TermsOfServicePage } from '@/features/public/legal/LegalPages'
import { SystemStatusPage } from '@/features/public/SystemStatusPage'
import {
  ForbiddenPage,
  MaintenancePage,
  NotFoundPage,
  RouteErrorPage,
  ServerErrorPage,
} from '@/features/public/SystemPages'
import { WelcomePage } from '@/features/public/WelcomePage'
import { AdminDashboard } from '../features/admin/AdminDashboard'
import { AdminUsersList, AdminUsersListEmpty, AdminUsersListLoading } from '../features/admin/AdminUsersList'
import { AdminUserDetail } from '../features/admin/AdminUserDetail'
import { AdminAuditActivity } from '../features/admin/AdminAuditActivity'
import { AdminOrganizationsList } from '../features/admin/AdminOrganizationsList'
import { RequireRole } from './RequireRole'
import { StudentLocationCheck } from '@/features/location/StudentLocationCheck'
import { StudentLobby } from '@/features/integrity/StudentLobby'
import { TeacherIntegrityReportPage } from '@/features/integrity-reports/TeacherIntegrityReportPage'
import { TeacherExamIntegrity, TeacherIntegrityIndex } from '@/features/integrity-reports/TeacherIntegrityReviewPages'
import { AdminOrganizationDetail } from '@/features/admin/AdminOrganizationDetail'
import { AdminExamsList } from '@/features/admin/AdminExamsList'
import { AdminActiveSessions } from '@/features/admin/AdminActiveSessions'
import { AdminIntegrity } from '@/features/admin/AdminIntegrity'
import { TeacherProjectorRoomCode } from '@/features/live-monitor/TeacherProjectorRoomCode'
import { TeacherLiveMonitor } from '@/features/live-monitor/TeacherLiveMonitor'
import { TeacherLiveSessions } from '@/features/live-monitor/TeacherLiveSessions'
import { TeacherExamsIndex } from '@/features/search/exams-index/TeacherExamsIndex'
import { GradingIndexPage } from '@/features/ai-correction/pages/GradingIndexPage'
import { GradingOverviewPage } from '@/features/ai-correction/pages/GradingOverviewPage'
import { ShortAnswerReviewPage } from '@/features/ai-correction/pages/ShortAnswerReviewPage'
import { SimilarAnswersPage } from '@/features/ai-correction/pages/SimilarAnswersPage'
import { ChoiceQuestionReviewPage } from '@/features/ai-correction/pages/ChoiceQuestionReviewPage'

function LegacyExamStep({ step }: { step: 'location' | 'security' }) {
  const { examId } = useParams()
  return examId ? <Navigate to={examStepPath(examId, step)} replace /> : <NotFoundPage />
}

import { ResultsIndexPage } from '@/features/results/pages/ResultsIndexPage'
import { ResultsPublicationPage } from '@/features/results/pages/ResultsPublicationPage'
import { StudentResultPage } from '@/features/results/pages/StudentResultPage'
import { StudentResultsPage } from '@/features/results/pages/StudentResultsPage'
import { AnalyticsIndexPage } from '@/features/analytics/pages/AnalyticsIndexPage'
import { ExamAnalyticsPage } from '@/features/analytics/pages/ExamAnalyticsPage'
/** Temporary placeholder inside Admin sections for upcoming nav items */
function AdminSectionPlaceholder({
  section,
  title,
  description,
}: {
  section: string
  title: string
  description: string
}) {
  return (
    <div className="p-8">
      <header className="mb-6">
        <p className="mb-1 text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">
          {section}
        </p>
        <h1 className="text-[26px] font-semibold leading-[34px] tracking-[-0.015em] text-[var(--graphite)] md:text-[30px] md:leading-[38px]">
          {title}
        </h1>
        <p className="mt-1.5 text-[15px] text-[var(--muted)]">{description}</p>
      </header>
      <div className="rounded-xl border border-[var(--line-strong)] bg-white p-8 text-center shadow-sm">
        <p className="text-[15px] font-semibold text-[var(--graphite)]">
          {title} screen not built yet
        </p>
        <p className="mt-1 text-[14px] text-[var(--muted)]">
          Temporary route kept until this section is implemented.
        </p>
      </div>
    </div>
  )
}

const BUILT_PATHS = ['/teacher', '/teacher/live', '/student', '/student/in-progress', '/admin', '/help', '/profile', '/notifications', '/contacts', '/teacher/onboarding', '/teacher/organization/members', '/teacher/organization', '/teacher/exams', '/teacher/exams/new', '/teacher/questions', '/teacher/invitations', integrityReviewPath, '/teacher/grading', '/teacher/results', '/student/results', '/teacher/analytics']

export const routes: RouteObject[] = [
  {
    element: <PublicLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        errorElement: <RouteErrorPage />,
        children: [
          { index: true, element: <WelcomePage /> },
          { path: 'privacy', element: <PrivacyPolicyPage /> },
          { path: 'terms', element: <TermsOfServicePage /> },
          { path: 'help', element: <HelpPage /> },
          { path: 'status', element: <SystemStatusPage /> },
          { path: '403', element: <ForbiddenPage /> },
          { path: '404', element: <NotFoundPage /> },
          { path: '500', element: <ServerErrorPage /> },
          { path: 'maintenance', element: <MaintenancePage /> },
          {
            element: <AuthLayout />,
            children: [
              { path: 'sign-in', element: <SignInPage /> },
              { path: 'sign-up', element: <SignUpPage /> },
              { path: 'forgot-password', element: <ForgotPasswordPage /> },
              { path: 'reset-password', element: <ResetPasswordPage /> },
              { path: 'oauth/:provider/:outcome', element: <OAuthCallbackPage /> },
              {
                element: <RequireSession allowNotOnboarded />,
                children: [{ path: 'welcome/role', element: <ChooseRolePage /> }],
              },
            ],
          },
          { path: 'verify-email', element: <VerifyEmailPage /> },
          { path: 'organization-invite', element: <AcceptInvitationPage /> },
          { path: 'exam/:code', element: <JoinExamPage /> },
          { path: 'signed-out', element: <SignedOutPage /> },
          { path: 'session-expired', element: <SessionExpiredPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
  {
    element: <RequireSession />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        element: <RequireRole role="student" />,
        children: [{
          path: 'student/exams/:examId',
          element: <StudentExamSession />,
          children: [
            { index: true, element: <AppLayout><StudentExamDetailsPage /></AppLayout> },
            { path: 'waiting', element: <AppLayout studentWaitingRoom><StudentWaitingRoom /></AppLayout> },
            { path: 'secure/:attemptId?', element: <StudentSecureExam /> },
          ],
        }],
      },
      {
        // Full-screen pages for a projector: no sidebar or top bar.
        element: <RequireRole role="teacher" />,
        children: [{ path: 'teacher/exams/:examId/room-code', element: <TeacherProjectorRoomCode /> }],
      },
      {
        element: <AppLayout />,
        children: [
          {
            errorElement: <RouteErrorPage />,
            children: [
              {
                element: <RequireRole role="teacher" />,
                children: [
                  { path : 'teacher/exams/:examId/location', element: <LegacyExamStep step="location" /> },
                  { path : 'teacher/exams/:examId/security', element: <LegacyExamStep step="security" /> } ,

                ],
              },
              {
                element: <RequireRole role="student" />,
                children: [
                  { path: 'student/exams/:examId/lobby', element: <StudentLobby /> },
                  { path: 'student', element: <StudentDashboardPage /> },
                  { path: 'student/in-progress', element: <StudentDashboardPage inProgress /> },
                  { path: 'student/exams/:examId/location/:attemptId', element: <StudentLocationCheck /> },
                  // Member 3 (US-39): the results notification of US-38 links to student/results/:examId.
                  { path: 'student/results', element: <StudentResultsPage /> },
                  { path: 'student/results/:examId', element: <StudentResultPage /> },
                ],
              },

              // Teammate's Profile & Notifications
              { path: 'profile', element: <ProfilePage /> },
              { path: 'notifications', element: <NotificationsPage /> },
              { path: 'contacts', element: <ContactsPage /> },
              { path: 'teacher/onboarding', element: <OnboardingPage /> },
              { path: 'teacher/organization', element: <SettingsPage /> },
              { path: 'teacher/organization/members', element: <MembersPage /> },
              { path: 'teacher/exams/:examId/invitations', element: <ExamInvitationsPage /> },

              {
                element: <RequireRole role="teacher" />,
                children: [
                  { path: 'teacher', element: <TeacherDashboard /> },
                  { path: 'teacher/grading', element: <GradingIndexPage /> },
                  { path: 'teacher/results', element: <ResultsIndexPage /> },
                  { path: 'teacher/analytics', element: <AnalyticsIndexPage /> },
                  { path: 'teacher/exams/:examId/analytics', element: <ExamAnalyticsPage /> },
                  { path: 'teacher/exams/:examId/results', element: <ResultsPublicationPage /> },
                  { path: 'teacher/exams/:examId/results/blocked', element: <ResultsPublicationPage /> },
                  { path: 'teacher/exams/:examId/grading', element: <GradingOverviewPage />},
                  { path: 'teacher/exams/:examId/grading/short', element: <ShortAnswerReviewPage />},
                  { path: 'teacher/exams/:examId/grading/similar', element: <SimilarAnswersPage />},
                  { path: 'teacher/exams/:examId/grading/qcm', element: <ChoiceQuestionReviewPage />},
                  { path: 'teacher/exams', element: <TeacherExamsIndex /> },
                  { path: integrityReviewPath.slice(1), element: <TeacherIntegrityIndex /> },
                  { path: 'teacher/integrity', element: <Navigate to={integrityReviewPath} replace /> },
                  { path: 'teacher/exams/:examId/integrity', element: <TeacherExamIntegrity /> },
                  { path: 'teacher/exams/:examId/integrity/:attemptId', element: <TeacherIntegrityReportPage /> },
                  { path: 'teacher/exams/:examId', element: <ExamOverviewPage /> },
                  { path: 'teacher/exams/:examId/published', element: <ExamPublicationSuccessPage /> },
                  {
                    element: <ExamBuilderPage />,
                    children: examBuilderRoutes,
                  },
                  { path: 'teacher/questions', element: <TeacherQuestionBankPage /> },
                  { path: 'teacher/invitations', element: <TeacherInvitationsIndex /> },
                  { path: 'teacher/live', element: <TeacherLiveSessions /> },
                  { path: 'teacher/exams/:examId/monitor', element: <TeacherLiveMonitor /> },
                  {
                    element: <QuestionEditorPage />,
                    children: [
                      { path: 'teacher/questions/new', element: null },
                      { path: 'teacher/questions/:questionId/edit', element: null },
                    ],
                  },
                ],
              },

              // Admin Routes (rendered directly into AppLayout)
              {
                element: <RequireRole role="admin" />,
                children: [
                  {
                    path: 'admin',
                    children: [
                      { index: true, element: <AdminDashboard /> },
                      {
                        path: 'statistics',
                        element: (
                          <AdminSectionPlaceholder
                            section="Overview"
                            title="Statistics"
                            description="Platform-wide analytics and completion trends."
                          />
                        ),
                      },
                      { path: 'users', element: <AdminUsersList /> },
                      { path: 'users/state/loading', element: <AdminUsersListLoading /> },
                      { path: 'users/state/empty', element: <AdminUsersListEmpty /> },
                      { path: 'users/:userId', element: <AdminUserDetail /> },
                      { path: 'organizations', element: <AdminOrganizationsList /> },
                      { path: 'organizations/:orgId', element: <AdminOrganizationDetail /> },
                      { path: 'exams', element: <AdminExamsList /> },
                      { path: 'sessions', element: <AdminActiveSessions /> },
                      { path: 'integrity', element: <AdminIntegrity /> },
                      { path: 'audit', element: <AdminAuditActivity /> },
                    ],
                  },
                ],
              },

              // Coming Soon
              ...comingSoonRoutes(BUILT_PATHS).map(({ path, title, owner }) => ({
                path,
                element: <ComingSoonPage title={title} owner={owner} />,
              })),
            ],
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]
