// Accounts and users (Member 1). Enum values match apps/api/prisma/schema.prisma exactly (docs/database.md#enumerations).

import type { UserOrganization } from './organizations'

export const PlatformRole = {
  admin: 'admin',
  teacher: 'teacher',
  student: 'student',
} as const
export type PlatformRole = (typeof PlatformRole)[keyof typeof PlatformRole]

export const UserStatus = {
  active: 'active',
  suspended: 'suspended',
} as const
export type UserStatus = (typeof UserStatus)[keyof typeof UserStatus]

export const AuthTokenType = {
  email_verification: 'email_verification',
  password_reset: 'password_reset',
} as const
export type AuthTokenType = (typeof AuthTokenType)[keyof typeof AuthTokenType]

export const OAuthProvider = {
  google: 'google',
  forty_two: 'forty_two',
} as const
export type OAuthProvider = (typeof OAuthProvider)[keyof typeof OAuthProvider]

export const OAuthProviderSegment = {
  google: 'google',
  forty_two: '42',
} as const
export type OAuthProviderSegment = (typeof OAuthProviderSegment)[OAuthProvider]

export const OAuthOutcome = {
  success: 'success',
  confirm: 'confirm',
  denied: 'denied',
  error: 'error',
} as const
export type OAuthOutcome = (typeof OAuthOutcome)[keyof typeof OAuthOutcome]

export type OAuthErrorCode =
  | 'OAUTH_STATE_MISMATCH'
  | 'OAUTH_PROVIDER_ERROR'
  | 'OAUTH_EMAIL_NOT_VERIFIED'
  | 'OAUTH_USE_OTHER_PROVIDER'
  | 'OAUTH_NOT_CONFIGURED'
  | 'OAUTH_ALREADY_LINKED'
  | 'ACCOUNT_SUSPENDED'

/** Another User in lists. */
export interface UserSummary {
  id: string
  name: string
  avatarUrl: string | null
}

export interface CurrentUser {
  id: string
  email: string
  name: string
  avatarUrl: string | null
  role: PlatformRole
  onboarded: boolean
  emailVerified: boolean
  createdAt: string
}

export interface UpdateProfileRequest {
  name: string
}

export interface SetAvatarRequest {
  fileId: string
}

export const PasswordPolicy = {
  minLength: 15,
  maxLength: 128,
} as const

export interface LoginRequest {
  email: string
  password: string
  rememberMe?: boolean
}

export interface AuthSession {
  user: CurrentUser
  organizations: UserOrganization[]
  expiresAt: string
}


export type SignedOutReason = 'never' | 'expired' | 'revoked'

export interface SignedOutSession {
  user: null
  reason: SignedOutReason
}

/** Answer of GET /auth/session. */
export type AuthSessionState = AuthSession | SignedOutSession

export interface RegisterRequest {
  name: string
  email: string
  password: string
  acceptTerms: true
}

export interface OAuthConfirmRequest {
  password: string
}

export interface SignInMethods {
  hasPassword: boolean
  providers: LinkedProvider[]
}

export interface LinkedProvider {
  provider: OAuthProvider
  linkedAt: string
}

export interface ConfirmEmailRequest {
  token: string
}

export interface ResendVerificationRequest {
  email: string
}

export interface OnboardingRequest {
  role: Exclude<PlatformRole, 'admin'>
  name?: string
}

/** `POST /auth/password/forgot` body. Always answered 202. */
export interface ForgotPasswordRequest {
  email: string
}

/** `POST /auth/password/reset` body: the token from the link's `#token=` part and the new password. */
export interface ResetPasswordRequest {
  token: string
  password: string
}
