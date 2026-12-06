import { Inject, Injectable } from '@nestjs/common'
import { REDIS_CLIENT, RedisClient } from '../../redis/redis.constants'

const MAX_EMAILS = 5
const WINDOW_SECONDS = 60 * 60

@Injectable()
export class EmailSendLimitService {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: RedisClient) {}

  async allow(email: string): Promise<boolean> {
    const key = `mail-limit:auth:${email}`
    const [count] = await this.redis.multi().incr(key).expire(key, WINDOW_SECONDS, 'NX').exec()
    return Number(count) <= MAX_EMAILS
  }
}
