// Owner: Member 3
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common'
import { ASSISTANT_QUESTIONS_PER_MINUTE, type AssistantStreamEvent } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import { REDIS_CLIENT, type RedisClient } from '../../redis/redis.constants'
import { AiClientService } from './ai-client.service'
import { checkAiRateLimit } from './ai-rate-limit'

/**
 * The teacher help assistant (decision G14): answers "how do I" questions about Evalune from the AI service's
 * help pages. Nothing is saved, and only the question text leaves the API (G7).
 */
@Injectable()
export class AssistantService {
  private readonly logger = new Logger(AssistantService.name)

  constructor(
    private readonly ai: AiClientService,
    @Inject(REDIS_CLIENT) private readonly redis: RedisClient,
  ) {}

  /**
   * Every check runs before this returns, so a refusal (429, 503) is a normal HTTP error. The stream then sends
   * the answer piece by piece and ends with `done` or `error`.
   */
  async startAnswerStream(question: string, userId: string, signal: AbortSignal): Promise<AsyncGenerator<AssistantStreamEvent>> {
    await checkAiRateLimit(
      this.redis, 'assistant', userId, ASSISTANT_QUESTIONS_PER_MINUTE,
      `You can ask ${ASSISTANT_QUESTIONS_PER_MINUTE} questions per minute. Wait a moment and try again.`,
    )
    if (!(await this.ai.health())) throw assistantUnavailable()
    return this.streamAnswer(question, signal)
  }

  private async *streamAnswer(question: string, signal: AbortSignal): AsyncGenerator<AssistantStreamEvent> {
    try {
      for await (const event of this.ai.streamAsk(question, signal)) {
        if (event.event === 'delta') {
          yield { event: 'delta', data: { text: event.text } }
        } else {
          yield { event: 'done', data: event.result }
          return
        }
      }
    } catch (error) {
      if (signal.aborted) return // The teacher closed the page.
      // Never log the question: it is the teacher's text.
      this.logger.warn(`Assistant answer failed: ${error instanceof Error ? error.message : String(error)}`)
      yield { event: 'error', data: { code: 'AI_UNAVAILABLE', message: 'The assistant stopped before finishing. Try again.' } }
    }
  }
}

const assistantUnavailable = () =>
  new AppError(HttpStatus.SERVICE_UNAVAILABLE, 'AI_UNAVAILABLE', 'The assistant is unavailable right now. Try again in a few minutes.')
