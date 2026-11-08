import type { RouteObject } from 'react-router'
import { PublicLayout } from '@/components/PublicLayout'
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
import { AdminUsersList } from '../features/admin/AdminUsersList'
import { AdminUserDetail } from '../features/admin/AdminUserDetail'
import { AdminAuditActivity } from '../features/admin/AdminAuditActivity'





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
          // Matches any URL no other route matched. Keep it last in the list for readability;
          // the router ranks `*` lowest anyway.
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
  {
    path : 'admin/users' ,
    element : <AdminUsersList />
  },
  {
    path : "admin/users/:userId" ,
    element : <AdminUserDetail />
  },
  {
    path : "admin/audit" ,
    element : <AdminAuditActivity />
  }
]
