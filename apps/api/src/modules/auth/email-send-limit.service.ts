import { HttpStatus, Inject, Injectable } from '@nestjs/common'
import { AppError } from '../../common/errors/app-error'
import { REDIS_CLIENT, RedisClient } from '../../redis/redis.constants'

const MAX_EMAILS = 5
const WINDOW_SECONDS = 60 * 60

// Reset and resend requests from one network: generous, since a whole school shares one address.
const MAX_REQUESTS_PER_IP = 20
const IP_WINDOW_SECONDS = 15 * 60

@Injectable()
export class EmailSendLimitService {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: RedisClient) {}

  async allow(email: string): Promise<boolean> {
    const key = `mail-limit:auth:${email}`
    const [count] = await this.redis.multi().incr(key).expire(key, WINDOW_SECONDS, 'NX').exec()
    return Number(count) <= MAX_EMAILS
  }

  /** Throws 429 with Retry-After once this IP asked for too many emails. Counted before any account lookup. */
  async assertIpAllowed(ip: string | undefined): Promise<void> {
    if (!ip) return
    const key = `mail-limit:ip:${ip}`
    const [count] = await this.redis.multi().incr(key).expire(key, IP_WINDOW_SECONDS, 'NX').exec()
    if (Number(count) <= MAX_REQUESTS_PER_IP) return

    const retryAfter = Math.max(1, await this.redis.ttl(key))
    throw new AppError(
      HttpStatus.TOO_MANY_REQUESTS,
      'TOO_MANY_REQUESTS',
      'Too many emails were requested from this network. Try again in a few minutes.',
      { headers: { 'Retry-After': String(retryAfter) } },
    )
  }
}
