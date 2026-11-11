
export interface ApiError {
  code: ErrorCode
  message: string
  fieldErrors?: Record<string, string[]>
}

export const ErrorCode = {
  // Any route (HTTP status in brackets)
  BAD_REQUEST: 'BAD_REQUEST', // 400: the body isn't valid JSON
  UNAUTHENTICATED: 'UNAUTHENTICATED', // 401: no session cookie
  SESSION_EXPIRED: 'SESSION_EXPIRED', // 401: a cookie, but no live session behind it
  SESSION_REVOKED: 'SESSION_REVOKED', // 401: the user was suspended or deleted
  FORBIDDEN: 'FORBIDDEN', // 403: role or membership check failed
  ORIGIN_NOT_ALLOWED: 'ORIGIN_NOT_ALLOWED', // 403: POST/PUT/PATCH/DELETE sent from another site (CSRF)
  NOT_FOUND: 'NOT_FOUND', // 404
  CONFLICT: 'CONFLICT', // 409: generic state conflict
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE', // 413
  VALIDATION_FAILED: 'VALIDATION_FAILED', // 422: see fieldErrors
  TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS', // 429: generic rate limit
  INTERNAL_ERROR: 'INTERNAL_ERROR', // 500: a bug; details only in the server log

  // Accounts (Member 1)
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS', // 401: wrong email or password
  ACCOUNT_SUSPENDED: 'ACCOUNT_SUSPENDED', // 403: right password, suspended account
  EMAIL_NOT_VERIFIED: 'EMAIL_NOT_VERIFIED', // 403: right password, email not confirmed yet
  TOO_MANY_ATTEMPTS: 'TOO_MANY_ATTEMPTS', // 429: login paused for this email (Retry-After)
  TOKEN_INVALID: 'TOKEN_INVALID', // 409: email link unknown, used, expired or replaced
  ALREADY_ONBOARDED: 'ALREADY_ONBOARDED', // 409: the role was already chosen
  EMAIL_TAKEN: 'EMAIL_TAKEN', // 409: thrown by UsersService.create; sign-up never shows it (F2)
  USER_NOT_FOUND: 'USER_NOT_FOUND', // 404
} as const
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode]
