import type { PlatformRole, UserStatus } from '@evalune/contracts'

/** Used by Guard */
export interface AccessProfile {
  role: PlatformRole
  status: UserStatus
  emailVerified: boolean
  onboarded: boolean
  deleted: boolean
}

export interface LoginCandidate {
  id: string
  passwordHash: string | null
  status: UserStatus
  emailVerified: boolean
  deleted: boolean
}

export interface NewUser {
  email: string
  name: string
  passwordHash: string
}

/** What happened when the API tried to create the first admin (A52). */
export type FirstAdminOutcome = 'created' | 'admin_exists' | 'email_taken'

export interface UserSummaryWithEmail {
  id: string
  name: string
  email: string
  avatarUrl: string | null
}
