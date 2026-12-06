import 'express-session'

declare module 'express-session' {
  interface SessionData {
    userId: string
    absoluteExpiresAt: number
    // suspended or deleted by admin
    revoked: boolean
  }
}

export interface SessionUser {
  userId: string
}
