import type { ReactNode } from 'react'
import { ScrollRestoration } from 'react-router'
import type { UserOrganization } from '@evalune/contracts'
import { SkipLink } from '@/components/SkipLink'
import { Toaster } from '@/components/toast/Toaster'
import { TeacherAssistant } from '@/features/assistant/TeacherAssistant'
import { landingPath } from '@/features/auth/landing'
import { useCurrentOrganization } from '@/features/organizations/current-organization'
import { FollowExamOrganization } from '@/features/organizations/FollowExamOrganization'
import { OrganizationSwitcher } from '@/features/organizations/OrganizationSwitcher'
import { NotificationsProvider } from '@/features/notifications/NotificationsProvider'
import { useSession } from '@/lib/session'
import { adminNav, teacherNavFor } from './navigation'
import { SidebarShell } from './SidebarShell'
import { StudentShell } from './StudentShell'
import { useSignOut } from './useSignOut'

function teacherLabel(organization: UserOrganization | null): string {
  if (!organization) return 'Teacher'
  return organization.role === 'owner' ? 'Teacher · Owner' : 'Teacher · Member'
}

/**
 * The layout route of every signed-in page : it picks the frame by role.
 */
export function AppLayout({ children, studentWaitingRoom = false }: { children?: ReactNode; studentWaitingRoom?: boolean }) {
  const { state } = useSession()
  const signOut = useSignOut()
  const organization = useCurrentOrganization()
  if (state.status !== 'signed-in') return null
  const { session } = state
  const { user } = session

  let frame
  if (user.role === 'student') {
    frame = <StudentShell user={user} signOut={signOut} waitingRoom={studentWaitingRoom}>{children}</StudentShell>
  } else if (user.role === 'admin') {
    frame = <SidebarShell variant="admin" groups={adminNav} user={user} roleLabel="Platform admin" home={landingPath(user)} signOut={signOut} />
  } else {
    const groups = teacherNavFor(organization?.role ?? 'none')
    frame = (
      <SidebarShell
        variant="teacher"
        groups={groups}
        user={user}
        roleLabel={teacherLabel(organization)}
        home={landingPath(user)}
        signOut={signOut}
        top={<OrganizationSwitcher />}
        content={<FollowExamOrganization />}
      />
    )
  }

  return (
    <>
      <SkipLink />
      <NotificationsProvider>{frame}</NotificationsProvider>
      {user.role === 'teacher' && <TeacherAssistant />}
      <Toaster />
      <ScrollRestoration />
    </>
  )
}
