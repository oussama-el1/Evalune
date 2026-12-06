import { createBrowserRouter, RouterProvider } from 'react-router'
import { ToastProvider } from '@/components/toast/ToastProvider'
import { SessionProvider } from '@/lib/session'
import { routes } from './routes'
import { AdminUsersList } from '@/features/admin/AdminUsersList'
import { AdminDashboard } from '../features/admin/AdminDashboard'

const router = createBrowserRouter(routes)

export function App() {
  return (
    <SessionProvider>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </SessionProvider>
  )
}
