import type { RequestHandler } from 'express'
import session from 'express-session'
import { RedisStore } from 'connect-redis'
import type { ConfigService } from '@nestjs/config'
import type { RedisClient } from '../../../redis/redis.constants'
import { SESSION_COOKIE, SESSION_IDLE_MS, SESSION_KEY_PREFIX, isProduction, sessionCookieOptions } from './session.config'

/** session middleware */
export function createSessionMiddleware(config: ConfigService, redis: RedisClient): RequestHandler {
  const production = isProduction(config)
  return session({
    name: SESSION_COOKIE,
    store: new RedisStore({ client: redis, prefix: SESSION_KEY_PREFIX }),
    secret: sessionSecrets(config, production),
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: { ...sessionCookieOptions(production), maxAge: SESSION_IDLE_MS },
  })
}

function sessionSecrets(config: ConfigService, production: boolean): string[] {
  const secrets = config.getOrThrow<string>('SESSION_SECRET').split(',').map((secret) => secret.trim())
  if (production && secrets.some((secret) => secret.length < 32)) {
    throw new Error('SESSION_SECRET: every secret must be at least 32 characters in production.')
  }
  return secrets
}
