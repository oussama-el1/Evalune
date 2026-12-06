// Owner: Member 3
import { HttpStatus } from '@nestjs/common'
import { AppError } from '../../common/errors/app-error'
import type { RedisClient } from '../../redis/redis.constants'

const WINDOW_SECONDS = 60

/**
 * Counts one AI request for `userId` under `scope` and answers 429 `TOO_MANY_REQUESTS` with `Retry-After` past
 * `limit` per minute. The window starts at the user's first request and lasts 60 s; a refused request still counts.
 * Shared by the AI features (G9, G14). TODO(Member 4): use the shared rate limiter when it exists.
 */
export async function checkAiRateLimit(
  redis: RedisClient,
  scope: string,
  userId: string,
  limit: number,
  message = 'Too many AI requests. Wait a minute and try again.',
): Promise<void> {
  const key = `ai:rate:${scope}:${userId}`
  const count = await redis.incr(key)
  if (count === 1) await redis.expire(key, WINDOW_SECONDS)
  if (count <= limit) return
  const ttl = await redis.ttl(key)
  // A key left without an expiry (the expire call failed) must not block the user forever.
  if (ttl < 0) await redis.expire(key, WINDOW_SECONDS)
  throw new AppError(HttpStatus.TOO_MANY_REQUESTS, 'TOO_MANY_REQUESTS', message, {
    headers: { 'Retry-After': String(ttl > 0 ? ttl : WINDOW_SECONDS) },
  })
}
