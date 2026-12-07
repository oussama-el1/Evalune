import { HttpStatus, Inject, Injectable } from '@nestjs/common'
import { AppError } from '../../common/errors/app-error'
import { REDIS_CLIENT, RedisClient } from '../../redis/redis.constants'

// The browser sends one batch at a time, so an honest attempt stays far below this.
const MAX_REQUESTS_PER_MINUTE = 120
const WINDOW_SECONDS = 60

/** Caps integrity event requests per attempt, before any database work. */
@Injectable()
export class IntegrityRequestLimit {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: RedisClient) {}

  async assertAllowed(attemptId: string): Promise<void> {
    const key = `integrity-requests:${attemptId}`
    const [count] = await this.redis.multi().incr(key).expire(key, WINDOW_SECONDS, 'NX').exec()
    if (Number(count) <= MAX_REQUESTS_PER_MINUTE) return

    const retryAfter = Math.max(1, await this.redis.ttl(key))
    throw new AppError(
      HttpStatus.TOO_MANY_REQUESTS,
      'TOO_MANY_REQUESTS',
      'Too many integrity requests for this attempt.',
      { headers: { 'Retry-After': String(retryAfter) } },
    )
  }
}
