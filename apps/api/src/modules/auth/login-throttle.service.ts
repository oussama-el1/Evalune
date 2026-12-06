import { HttpStatus, Inject, Injectable } from '@nestjs/common'
import { AppError } from '../../common/errors/app-error'
import { REDIS_CLIENT, RedisClient } from '../../redis/redis.constants'

/**
 * Decision P2: 5 failed logins on one email pause that email for 15 minutes. Counted per account
 * only, never per IP: a whole school signs in from one IP at exam start, and its typos must not
 * lock everyone out. Request floods are slowed by Nginx's per-IP rate limit instead.
 */
const MAX_FAILURES = 5
const WINDOW_SECONDS = 15 * 60

const failKey = (email: string): string => `login-fail:email:${email}`

/**
 * Brute-force protection for POST /auth/login.
 */
@Injectable()
export class LoginThrottleService {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: RedisClient) {}

  /** Throws 429 TOO_MANY_ATTEMPTS with Retry-After when this email is paused. */
  async assertNotPaused(email: string): Promise<void> {
    const key = failKey(email)
    if (Number(await this.redis.get(key)) < MAX_FAILURES) return

    const retryAfter = Math.max(1, await this.redis.ttl(key))
    throw new AppError(
      HttpStatus.TOO_MANY_REQUESTS,
      'TOO_MANY_ATTEMPTS',
      'Too many failed sign-in attempts. Try again later, or reset your password.',
      { headers: { 'Retry-After': String(retryAfter) } },
    )
  }

  /** One more failure for this email. */
  async recordFailure(email: string): Promise<void> {
    const key = failKey(email)
    const [count] = await this.redis
      .multi()
      .incr(key)
      .expire(key, WINDOW_SECONDS, 'NX')
      .exec()
    // The failure that reaches the limit starts a full 15-minute pause.
    if (Number(count) === MAX_FAILURES) await this.redis.expire(key, WINDOW_SECONDS)
  }

  /** Clear email failure, called when password is right. */
  async clearEmail(email: string): Promise<void> {
    await this.redis.del(failKey(email))
  }
}
