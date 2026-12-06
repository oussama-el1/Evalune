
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
  TAG_CURSOR_EXPIRED: 'TAG_CURSOR_EXPIRED', // 422: restart question tag discovery from the first page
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
  OAUTH_CONFIRM_EXPIRED: 'OAUTH_CONFIRM_EXPIRED', // 409: no password confirmation waiting for this browser; start again (A43)
  OAUTH_LAST_SIGN_IN_METHOD: 'OAUTH_LAST_SIGN_IN_METHOD', // 409: unlinking would leave no way to sign in (A45)
  OWN_ADMIN_ACCOUNT: 'OWN_ADMIN_ACCOUNT', // 409: an admin cannot change the role of, suspend or delete their own account (A49)
  // Google and 42 sign-in: never an HTTP body, only `?code=` on the web page /oauth/{provider}/error (A41)
  OAUTH_STATE_MISMATCH: 'OAUTH_STATE_MISMATCH', // the callback was not started by this browser, or the flow expired or was used
  OAUTH_PROVIDER_ERROR: 'OAUTH_PROVIDER_ERROR', // the provider failed, timed out or answered something invalid
  OAUTH_EMAIL_NOT_VERIFIED: 'OAUTH_EMAIL_NOT_VERIFIED', // the provider says the email is not verified (A38)
  OAUTH_USE_OTHER_PROVIDER: 'OAUTH_USE_OTHER_PROVIDER', // the account with this email signs in with the other provider (A37)
  OAUTH_NOT_CONFIGURED: 'OAUTH_NOT_CONFIGURED', // this server has no credentials for the provider
  OAUTH_ALREADY_LINKED: 'OAUTH_ALREADY_LINKED', // linking from the profile: that provider account is someone else's, or mine already has one (A45)

  // Organizations (Member 1)
  ORGANIZATION_SUSPENDED: 'ORGANIZATION_SUSPENDED', // 409: a suspended organization is read-only
  ORGANIZATION_HAS_ACTIVE_EXAMS: 'ORGANIZATION_HAS_ACTIVE_EXAMS', // 409: delete refused, an exam is Published, Open, Closed or In review (O3)
  MEMBER_HAS_ACTIVE_EXAMS: 'MEMBER_HAS_ACTIVE_EXAMS', // 409: remove refused, the member owns such an exam (O4)
  OWNER_CANNOT_BE_REMOVED: 'OWNER_CANNOT_BE_REMOVED', // 409: transfer ownership first (O10)
  TEACHER_ACCOUNT_REQUIRED: 'TEACHER_ACCOUNT_REQUIRED', // 403: a student or admin opened a teacher invitation (O9)
  INVITATION_EXPIRED: 'INVITATION_EXPIRED', // 409: the 7 days are over; the Owner can send a new one (O2)
  ALREADY_MEMBER: 'ALREADY_MEMBER', // 409: the invitation was already accepted, or I joined another way

  // Contacts (Member 1)
  CONTACT_EXISTS: 'CONTACT_EXISTS', // 409: you are already contacts
  CONTACT_REQUEST_EXISTS: 'CONTACT_REQUEST_EXISTS', // 409: you already sent this person a request
  CONTACT_REQUEST_INCOMING: 'CONTACT_REQUEST_INCOMING', // 409: this person already sent you a request; accept it instead
  CONTACT_NOT_FOUND: 'CONTACT_NOT_FOUND', // 404: this person is not one of your contacts
  CONTACT_REQUEST_NOT_FOUND: 'CONTACT_REQUEST_NOT_FOUND', // 404: no pending request with this person

  // Exam invitations and joining (Member 1)
  EXAM_CLOSED: 'EXAM_CLOSED', // 409: the exam is closed, cancelled or later; invitations and the link can't change (I6)
  EXAM_NOT_PUBLISHED: 'EXAM_NOT_PUBLISHED', // 409: resend refused, a draft has no link yet; its emails go at publish (I6)
  EXAM_NOT_SENDABLE: 'EXAM_NOT_SENDABLE', // 409: resend refused, the exam's link doesn't work right now (I30)
  INVITATION_NOT_FOUND: 'INVITATION_NOT_FOUND', // 404: no such invitation in this exam
  INVITATION_NOT_PENDING: 'INVITATION_NOT_PENDING', // 409: approve or deny refused, the request is not waiting
  INVITATION_NOT_RESENDABLE: 'INVITATION_NOT_RESENDABLE', // 409: resend only for Invited and Opened (I19)
  INVITATION_NOT_REVOCABLE: 'INVITATION_NOT_REVOCABLE', // 409: a denied request can't be revoked
  ATTEMPT_ALREADY_STARTED: 'ATTEMPT_ALREADY_STARTED', // 409: revoke refused, the student started (I5); join refused, a deleted account with this email started (I25)
  STUDENT_ACCOUNT_REQUIRED: 'STUDENT_ACCOUNT_REQUIRED', // 403: a teacher or admin tried to join an exam (I13)
  NOT_INVITED: 'NOT_INVITED', // 403: invite-only exam, and my verified email is not on the list (I13)
  JOIN_CLOSED: 'JOIN_CLOSED', // 409: window over, exam not Published or Open, or organization suspended (I5)
  INVITATION_REVOKED: 'INVITATION_REVOKED', // 409: the teacher revoked my invitation
  REQUEST_DENIED: 'REQUEST_DENIED', // 409: the teacher denied my request to join
  EXAM_FULL: 'EXAM_FULL', // 409: the open link reached its capacity (I10)

  // Exam sessions (Member 2)
  EXAM_CONNECTION_REQUIRED: 'EXAM_CONNECTION_REQUIRED', // 403: missing or retired Attempt ownership

  // Files (Member 1)
  FILE_TOO_LARGE: 'FILE_TOO_LARGE', // 413: over the purpose limit, or over 10 MB
  FILE_TYPE_NOT_ALLOWED: 'FILE_TYPE_NOT_ALLOWED', // 422: extension not accepted, or content doesn't match it
  FILE_UNREADABLE: 'FILE_UNREADABLE', // 422: damaged image, too many pixels, or a CSV that isn't UTF-8 text
  IMAGE_TOO_SMALL: 'IMAGE_TOO_SMALL', // 422: avatar under 256 px on its shorter side
  FILE_IN_USE: 'FILE_IN_USE', // 409: delete refused, something still uses the file (an avatar, a question…)
  FILE_LINK_INVALID: 'FILE_LINK_INVALID', // 403: file link expired or changed; ask the page for a new one

  // Grading (Member 3)
  NOT_IMPLEMENTED: 'NOT_IMPLEMENTED', // 501: the route exists but a dependency is not built yet (answer-key correction waits on G4)
  AI_UNAVAILABLE: 'AI_UNAVAILABLE', // 503: the AI service is down or busy; grade by hand or try again later (G9)
  AI_REFUSED: 'AI_REFUSED', // 422: the AI refused this answer (possible prompt injection) or it has no reference; grade by hand, never retried (G9)
} as const
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode]
