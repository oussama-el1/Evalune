import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import type { Request, Response } from 'express'
import { REDIS_CLIENT, RedisClient } from '../../../redis/redis.constants'
import { RealtimeService } from '../../notifications/realtime.service'
import {
  REMEMBER_ME_MS,
  SESSION_ABSOLUTE_MS,
  SESSION_COOKIE,
  SESSION_KEY_PREFIX,
  isProduction,
  sessionCookieOptions,
  userSessionsKey,
} from './session.config'
import type { SessionUser } from './session.types'

/** Service for managing user sessions. */
@Injectable()
export class SessionService {
  private readonly production: boolean

  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: RedisClient,
    config: ConfigService,
    private readonly realtime: RealtimeService,
  ) {
    this.production = isProduction(config)
  }

  /** Sign-in: a NEW session*/
  async start(req: Request, userId: string, { rememberMe }: { rememberMe: boolean }): Promise<void> {
    await this.forgetInUserSet(req) // someone else was signed in on this browser
    const previousSessionId = req.sessionID
    await regenerate(req) // old id destroyed in Redis, new random id
    this.realtime.disconnectSession(previousSessionId) // old session's sockets too
    req.session.userId = userId
    req.session.absoluteExpiresAt = Date.now() + (rememberMe ? REMEMBER_ME_MS : SESSION_ABSOLUTE_MS)
    if (rememberMe) req.session.cookie.maxAge = REMEMBER_ME_MS
    await save(req)

    const key = userSessionsKey(userId)
    await this.redis
      .multi()
      .sAdd(key, req.sessionID)
      .expire(key, REMEMBER_ME_MS / 1000)
      .exec()
  }

  /** Get signed-in user from the session */
  async getSessionUser(req: Request, res: Response): Promise<SessionUser | null> {
    const { userId, absoluteExpiresAt } = req.session
    if (!userId) return null
    if (!absoluteExpiresAt || Date.now() >= absoluteExpiresAt) {
      await this.end(req, res)
      return null
    }
    return { userId }
  }

  /** Sign-out: Delete session */
  async end(req: Request, res: Response): Promise<void> {
    await this.forgetInUserSet(req)
    const sessionId = req.sessionID
    await destroy(req)
    this.realtime.disconnectSession(sessionId)
    res.clearCookie(SESSION_COOKIE, sessionCookieOptions(this.production))
  }

  /** Sign the user out everywhere */
  async revokeAllForUser(userId: string): Promise<number> {
    const key = userSessionsKey(userId)
    this.realtime.disconnectUser(userId) // every tab and device, even if no session is left
    const sessionIds = await this.redis.sMembers(key)
    if (sessionIds.length === 0) return 0
    const [deleted] = await this.redis
      .multi()
      .del(sessionIds.map((id) => SESSION_KEY_PREFIX + id))
      .sRem(key, sessionIds)
      .exec()
    return Number(deleted)
  }

  /**
   * Suspended or deleted account: sign the user out everywhere, but keep each session as a
   * "revoked" marker until it would have expired, so the next request says why (A20).
   */
  async revokeAllForBlockedUser(userId: string): Promise<number> {
    const key = userSessionsKey(userId)
    this.realtime.disconnectUser(userId)
    const sessionIds = await this.redis.sMembers(key)
    for (const sessionId of sessionIds) await this.markRevoked(sessionId)
    if (sessionIds.length > 0) await this.redis.sRem(key, sessionIds)
    return sessionIds.length
  }

  /** True while the session still belongs to this user: not signed out, revoked or expired. Long-lived streams re-check it. */
  async isActive(sessionId: string, userId: string): Promise<boolean> {
    const stored = await this.redis.get(SESSION_KEY_PREFIX + sessionId)
    if (!stored) return false
    const session = JSON.parse(stored) as { userId?: string; revoked?: boolean; absoluteExpiresAt?: number }
    return session.userId === userId && !session.revoked && (session.absoluteExpiresAt ?? 0) > Date.now()
  }

  /** True when this session was ended by an admin; ends it for good. */
  async endIfRevoked(req: Request, res: Response): Promise<boolean> {
    if (!req.session.revoked) return false
    await this.end(req, res)
    return true
  }

  // Keeps only the cookie settings (not the user) and the remaining lifetime of the session.
  private async markRevoked(sessionId: string): Promise<void> {
    const sessionKey = SESSION_KEY_PREFIX + sessionId
    const stored = await this.redis.get(sessionKey)
    if (!stored) return
    const { cookie } = JSON.parse(stored) as { cookie: unknown }
    await this.redis.set(sessionKey, JSON.stringify({ cookie, revoked: true }), { KEEPTTL: true })
  }

  private async forgetInUserSet(req: Request): Promise<void> {
    const userId = req.session.userId
    if (userId) await this.redis.sRem(userSessionsKey(userId), req.sessionID)
  }
}

function regenerate(req: Request): Promise<void> {
  return new Promise((resolve, reject) => req.session.regenerate((error) => (error ? reject(error) : resolve())))
}

function save(req: Request): Promise<void> {
  return new Promise((resolve, reject) => req.session.save((error) => (error ? reject(error) : resolve())))
}

function destroy(req: Request): Promise<void> {
  return new Promise((resolve, reject) => req.session.destroy((error) => (error ? reject(error) : resolve())))
}
