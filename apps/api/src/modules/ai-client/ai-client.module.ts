// Owner: Member 3
import { Module } from '@nestjs/common'
import { AiClientService } from './ai-client.service'
import { AiJobQueue } from './ai-job-queue'

/**
 * Calls to the internal AI service (docs/api/ai-service.md) and the Redis job queue for them (G9).
 * Used by Grading only. REDIS_CLIENT comes from the global RedisModule, ConfigService from the global config.
 */
@Module({
  providers: [AiClientService, AiJobQueue],
  exports: [AiClientService, AiJobQueue],
})
export class AiClientModule {}
