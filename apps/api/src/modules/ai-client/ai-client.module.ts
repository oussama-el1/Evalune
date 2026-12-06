// Owner: Member 3
import { Module } from '@nestjs/common'
import { AiClientService } from './ai-client.service'
import { AiJobQueue } from './ai-job-queue'
import { AssistantController } from './assistant.controller'
import { AssistantService } from './assistant.service'

/**
 * Calls to the internal AI service (docs/api/ai-service.md) and the Redis job queue for them (G9), used by Grading,
 * and the teacher help assistant route (POST /assistant/ask, G14). REDIS_CLIENT comes from the global RedisModule,
 * ConfigService from the global config.
 */
@Module({
  controllers: [AssistantController],
  providers: [AiClientService, AiJobQueue, AssistantService],
  exports: [AiClientService, AiJobQueue],
})
export class AiClientModule {}
