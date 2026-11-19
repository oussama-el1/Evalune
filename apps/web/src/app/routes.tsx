import type { RouteObject } from 'react-router'
import { PublicLayout } from '@/components/PublicLayout'
import { AppLayout } from '@/components/shell/AppLayout'
import { ComingSoonPage } from '@/components/shell/ComingSoonPage'
import { comingSoonRoutes } from '@/components/shell/navigation'
import { ProfilePage } from '@/features/account/ProfilePage'
import { NotificationsPage } from '@/features/notifications/NotificationsPage'
import { AcceptInvitationPage } from '@/features/organizations/AcceptInvitationPage'
import { MembersPage } from '@/features/organizations/MembersPage'
import { SettingsPage } from '@/features/organizations/SettingsPage'
import { OnboardingPage } from '@/features/organizations/OnboardingPage'
import { AuthLayout } from '@/features/auth/AuthLayout'
import { ChooseRolePage } from '@/features/auth/ChooseRolePage'
import { DashboardPlaceholder } from '@/features/auth/DashboardPlaceholder'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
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

const BUILT_PATHS = ['/teacher', '/student', '/admin', '/help', '/profile', '/notifications', '/teacher/onboarding', '/teacher/organization/members', '/teacher/organization']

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
              {
                element: <RequireSession allowNotOnboarded />,
                children: [
                  { path: 'welcome/role', element: <ChooseRolePage /> }
                ]
              },
            ],
          },
          { path: 'verify-email', element: <VerifyEmailPage /> },
          { path: 'organization-invite', element: <AcceptInvitationPage /> },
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
        element: <AppLayout />,
        children: [
          {
            errorElement: <RouteErrorPage />,
            children: [
              // Placeholders
              { path: 'teacher', element: <DashboardPlaceholder title="Teacher dashboard" owner="Member 2" /> },
              { path: 'student', element: <DashboardPlaceholder title="Student dashboard" owner="Member 2" /> },
              { path: 'admin', element: <DashboardPlaceholder title="Admin dashboard" owner="Member 4" /> },
              { path: 'profile', element: <ProfilePage /> },
              { path: 'notifications', element: <NotificationsPage /> },
              { path: 'teacher/onboarding', element: <OnboardingPage /> },
              { path: 'teacher/organization', element: <SettingsPage /> },
              { path: 'teacher/organization/members', element: <MembersPage /> },
              // Comming Soon
              ...comingSoonRoutes(BUILT_PATHS).map(({ path, title, owner }) =>
                (
                  { path, element: <ComingSoonPage title={title} owner={owner} />, }
                )
              ),
            ],
          },
        ],
      },
    ],
  },
]
