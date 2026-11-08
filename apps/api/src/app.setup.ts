import { ValidationPipe } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { HttpExceptionFilter } from './common/filters/http-exception.filter'
import { noStore } from './common/security/no-store.middleware'
import { originCheck } from './common/security/origin-check.middleware'
import { validationExceptionFactory } from './common/validation/validation-exception.factory'
import { createSessionMiddleware } from './modules/auth/session/session.middleware'
import { REDIS_CLIENT, RedisClient } from './redis/redis.constants'

export function configureApp(app: NestExpressApplication): void {
  const config = app.get(ConfigService)

  app.set('trust proxy', 1)

  app.use(originCheck(config.getOrThrow<string>('APP_URL')))
  app.use(noStore)
  app.use(createSessionMiddleware(config, app.get<RedisClient>(REDIS_CLIENT)))

  app.setGlobalPrefix('api/v1')
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      stopAtFirstError: true,
      transform: true,
      exceptionFactory: validationExceptionFactory,
    }),
  )
  app.useGlobalFilters(new HttpExceptionFilter())
}
