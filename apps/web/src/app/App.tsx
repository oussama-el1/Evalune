// Routes and layouts go here (Member 4: router, layouts, role guards).
// Pages come from src/features/<feature>/ and are ported from reference/figma-make.
import { AdminUsersList } from '@/features/admin/AdminUsersList'
import { AdminDashboard } from '../features/admin/AdminDashboard'

export function App() {
  return <AdminUsersList />
}
