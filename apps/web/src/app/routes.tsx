import type { RouteObject } from 'react-router'
import { PublicLayout } from '@/components/PublicLayout'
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

/*
 * Every URL of the app, as data. Routes are nested: a parent with an `element` and no `path` is a
 * layout route, and its children render inside its <Outlet />.
 * Owner of the router: Member 4. Pages come from src/features/<feature>/.
 */
export const routes: RouteObject[] = [
  {
    element: <PublicLayout />,
    // Last resort, if the layout itself fails: the error page without header and footer.
    errorElement: <RouteErrorPage />,
    children: [
      {
        // A pathless route that only catches errors: a failing page is replaced by the error page,
        // but the header and footer around it stay.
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
          { path: 'signed-out', element: <SignedOutPage /> },
          { path: 'session-expired', element: <SessionExpiredPage /> },
          {
            element: <RequireSession />,
            children: [
              // PLACEHOLDERS until we create Dashboard
              { path: 'teacher', element: <DashboardPlaceholder title="Teacher dashboard" owner="Member 2" /> },
              { path: 'teacher/onboarding', element: <DashboardPlaceholder title="Set up your organization" owner="Member 2" /> },
              { path: 'student', element: <DashboardPlaceholder title="Student dashboard" owner="Member 2" /> },
              { path: 'admin', element: <DashboardPlaceholder title="Admin dashboard" owner="Member 4" /> },
            ],
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]
