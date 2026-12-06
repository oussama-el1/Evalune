import { HttpStatus, Inject, Injectable } from '@nestjs/common'
import { AppError } from '../../common/errors/app-error'
import { REDIS_CLIENT, RedisClient } from '../../redis/redis.constants'

@Injectable()
export class RateLimiterService
{
    constructor (       @Inject(REDIS_CLIENT)
                        private readonly redis: RedisClient
                ) {}

    async check(key: string, limit: number, windowSeconds: number): Promise<void>
    {
        const [count, , ttl] = await this.redis
            .multi()
            .incr(key)
            .expire(key, windowSeconds, 'NX')
            .ttl(key) // get the remaining time to live for the key
            .exec() // execute the commands in a transaction

        if (Number(count) > limit)
        {
            throw new AppError(HttpStatus.TOO_MANY_REQUESTS, 'TOO_MANY_REQUESTS', 'Too many requests. Try again later.',
                {
                    headers: {
                        'Retry-After': String(Math.max(1, Number(ttl)))
                    }
                })
        }
    }
}