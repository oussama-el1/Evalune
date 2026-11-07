import type { RequestHandler } from 'express'
import session from 'express-session'
import { RedisStore } from 'connect-redis'
import type { ConfigService } from '@nestjs/config'
import type { RedisClient } from '../../redis/redis.constants'

export const SESSION_COOKIE = 'evalune.sid'
export const SESSION_IDLE_MS = 8 * 60 * 60 * 1000
export const SESSION_KEY_PREFIX = 'sess:'

/** session middleware */
export function createSessionMiddleware(config: ConfigService, redis: RedisClient): RequestHandler {
  const production = config.get<string>('NODE_ENV') === 'production'
  return session({
    name: SESSION_COOKIE,
    store: new RedisStore({ client: redis, prefix: SESSION_KEY_PREFIX }),
    secret: sessionSecrets(config, production),
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: production,
      maxAge: SESSION_IDLE_MS,
    },
  })
}

function sessionSecrets(config: ConfigService, production: boolean): string[] {
  const secrets = config.getOrThrow<string>('SESSION_SECRET').split(',').map((secret) => secret.trim())
  if (production && secrets.some((secret) => secret.length < 32)) {
    throw new Error('SESSION_SECRET: every secret must be at least 32 characters in production.')
  }
  return secrets
}
