import type { ConfigService } from '@nestjs/config'

export const SESSION_COOKIE = 'evalune.sid'
export const SESSION_KEY_PREFIX = 'sess:'

/** Redis set listing a user's session ids (decision A1), so all of them can be revoked at once. */
export const userSessionsKey = (userId: string): string => `user-sessions:${userId}`

const HOUR_MS = 60 * 60 * 1000

export const SESSION_IDLE_MS = 8 * HOUR_MS
export const SESSION_ABSOLUTE_MS = 24 * HOUR_MS
export const REMEMBER_ME_MS = 30 * 24 * HOUR_MS

export function isProduction(config: ConfigService): boolean {
  return config.get<string>('NODE_ENV') === 'production'
}

export function sessionCookieOptions(production: boolean) {
  return { path: '/', httpOnly: true, sameSite: 'lax', secure: production } as const
}
