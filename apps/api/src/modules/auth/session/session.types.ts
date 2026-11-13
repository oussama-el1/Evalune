import 'express-session'

declare module 'express-session' {
  interface SessionData {
    userId: string
    absoluteExpiresAt: number
  }
}

export interface SessionUser {
  userId: string
}
