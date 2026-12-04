// Owner: Member 3
import { Injectable, Logger } from '@nestjs/common'
import { OnEvent } from '@nestjs/event-emitter'
import { ATTEMPT_SUBMITTED, type AttemptSubmitted } from '../../common/events'
import { GradingService } from './grading.service'
import { ShortAnswerGradingService } from './short-answer-grading.service'

/**
 * On `attempt.submitted` (emitted by ExamSessions after its commit, M3):
 * - US-34: QCM answers are scored at once;
 * - US-35: short answers get a grade with `aiStatus = pending`, and an AI job is queued for each.
 * A failure is logged, never thrown back into the submit. Regrade recomputes missing QCM scores; the
 * short-answer queue page creates any missing short-answer grade.
 */
@Injectable()
export class GradingListener {
  private readonly logger = new Logger(GradingListener.name)

  constructor(
    private readonly grading: GradingService,
    private readonly shortAnswers: ShortAnswerGradingService,
  ) {}

  @OnEvent(ATTEMPT_SUBMITTED, { async: true })
  async onAttemptSubmitted(event: AttemptSubmitted): Promise<void> {
    try {
      await this.grading.gradeSubmission(event)
    } catch (error) {
      this.logger.error(
        `QCM grading failed for attempt ${event.attemptId} (exam ${event.examId})`,
        error instanceof Error ? error.stack : String(error),
      )
    }
    try {
      await this.shortAnswers.gradeSubmission(event)
    } catch (error) {
      this.logger.error(
        `Short-answer grading failed for attempt ${event.attemptId} (exam ${event.examId})`,
        error instanceof Error ? error.stack : String(error),
      )
    }
  }
}
