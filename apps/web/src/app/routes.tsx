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
import { AdminLayout } from '@/components/AdminLayout'
import { AdminDashboard } from '../features/admin/AdminDashboard'
import { AdminUsersList, AdminUsersListEmpty, AdminUsersListLoading } from '../features/admin/AdminUsersList'
import { AdminUserDetail } from '../features/admin/AdminUserDetail'
import { AdminAuditActivity } from '../features/admin/AdminAuditActivity'
import { AdminOrganizationsList } from '../features/admin/AdminOrganizationsList'
import { RequireRole } from './RequireRole'

/** Temporary placeholder inside AdminLayout for upcoming nav sections */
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
    <main className="min-h-screen bg-[var(--canvas)] p-8">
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
          Temporary route kept inside the Admin shell until this section is implemented.
        </p>
      </div>
    </main>
  )
}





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
            ],
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
   {
      element : <RequireSession /> ,
      errorElement : <RouteErrorPage />,
      children : [
        {
          element : <RequireRole role = 'admin' />,
          children : [
              {
                  path : 'admin' ,
                  element : <AdminLayout />,
                  children :
                  [
                    {
                      index : true ,
                      element : <AdminDashboard/>
                    },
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
                    { path: 'organizations/:orgId', element: (
                        <AdminSectionPlaceholder
                          section="oragnizations Id"
                          title="oragnizations Id"
                          description="By oragnizations Id"
                        />
                      ), }, // not found for now
                    {
                      path: 'exams',
                      element: (
                        <AdminSectionPlaceholder
                          section="Operations"
                          title="Exams"
                          description="All platform exams across organizations."
                        />
                      ),
                    },
                    {
                      path: 'sessions',
                      element: (
                        <AdminSectionPlaceholder
                          section="Operations"
                          title="Active sessions"
                          description="Currently running exam attempts across the platform."
                        />
                      ),
                    },
                    {
                      path: 'integrity',
                      element: (
                        <AdminSectionPlaceholder
                          section="Operations"
                          title="Integrity"
                          description="Escalated integrity alerts awaiting review."
                        />
                      ),
                    },
                    { path: 'audit', element: <AdminAuditActivity /> },
                    {
                      path: 'settings',
                      element: (
                        <AdminSectionPlaceholder
                          section="Governance"
                          title="Settings"
                          description="Platform governance and security defaults."
                        />
                      ),
                    },
                  ]
                  }
          ]

        }

      ],
  }
]
