import { ScrollRestoration } from 'react-router'
import type { AuthSession } from '@evalune/contracts'
import { SkipLink } from '@/components/SkipLink'
import { Toaster } from '@/components/toast/Toaster'
import { landingPath } from '@/features/auth/landing'
import { currentOrganization } from '@/features/organizations/current-organization'
import { NotificationsProvider } from '@/features/notifications/NotificationsProvider'
import { useSession } from '@/lib/session'
import { adminNav, teacherNavFor } from './navigation'
import { SidebarShell } from './SidebarShell'
import { StudentShell } from './StudentShell'
import { useSignOut } from './useSignOut'

function teacherLabel(session: AuthSession): string {
  const roles = session.organizations.map((organization) => organization.role)
  if (roles.includes('owner')) return 'Teacher · Owner'
  if (roles.includes('member')) return 'Teacher · Member'
  return 'Teacher'
}

/**
 * The layout route of every signed-in page : it picks the frame by role.
 */
export function AppLayout() {
  const { state } = useSession()
  const signOut = useSignOut()
  if (state.status !== 'signed-in') return null
  const { session } = state
  const { user } = session

  let frame
  if (user.role === 'student') {
    frame = <StudentShell user={user} signOut={signOut} />
  } else if (user.role === 'admin') {
    frame = <SidebarShell variant="admin" groups={adminNav} user={user} roleLabel="Platform admin" home={landingPath(user)} signOut={signOut} />
  } else {
    const standing = currentOrganization(state)?.role ?? 'none'
    const groups = teacherNavFor(standing)
    frame = <SidebarShell variant="teacher" groups={groups} user={user} roleLabel={teacherLabel(session)} home={landingPath(user)} signOut={signOut} />
  }

  return (
    <>
      <SkipLink />
      <NotificationsProvider>{frame}</NotificationsProvider>
      <Toaster />
      <ScrollRestoration />
    </>
  )
}
