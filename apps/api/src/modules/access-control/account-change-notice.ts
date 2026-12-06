import type { AdminUserDetailResponse, NotificationCategory, PlatformRole } from '@evalune/contracts'

export interface AccountChangeNotice {
  type: string
  category: NotificationCategory
  title: string
  body: string
}

type AccountState = Pick<AdminUserDetailResponse, 'name' | 'role' | 'status' | 'suspendReason'>

const ROLE_NAMES: Record<PlatformRole, string> = { admin: 'Admin', teacher: 'Teacher', student: 'Student' }

/** What to tell a user after an admin changed their account */
export function accountChangeNotice(before: AccountState, after: AccountState): AccountChangeNotice | null {
  if (before.status !== 'suspended' && after.status === 'suspended') {
    return {
      type: 'account.suspended',
      category: 'alert',
      title: 'Your account was suspended',
      body: after.suspendReason ? `An administrator suspended your account. Reason: ${after.suspendReason}` : 'An administrator suspended your account.',
    }
  }
  if (before.status === 'suspended' && after.status === 'active') {
    return {
      type: 'account.restored',
      category: 'update',
      title: 'Your account was restored',
      body: 'An administrator restored your account. You can use Evalune again.',
    }
  }
  if (before.role !== after.role) {
    return {
      type: 'account.role_changed',
      category: 'update',
      title: 'Your account role changed',
      body: `An administrator changed your role to ${ROLE_NAMES[after.role]}.`,
    }
  }
  if (before.name !== after.name) {
    return {
      type: 'account.renamed',
      category: 'update',
      title: 'Your name was changed',
      body: `An administrator changed your name to ${after.name}.`,
    }
  }
  return null
}
