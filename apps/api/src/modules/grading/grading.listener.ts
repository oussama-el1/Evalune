// Owner: Member 3
import { Injectable, Logger } from '@nestjs/common'
import { OnEvent } from '@nestjs/event-emitter'
import { ATTEMPT_SUBMITTED, type AttemptSubmitted } from '../../common/events'
import { GradingService } from './grading.service'

/**
 * US-34: QCM scores exist as soon as the student submits. ExamSessions emits `attempt.submitted`
 * after its commit (M3). A failure here is logged, never thrown back into the submit, and
 * POST /exams/{examId}/grading/qcm/regrade recomputes any missing score.
 */
@Injectable()
export class GradingListener {
  private readonly logger = new Logger(GradingListener.name)

  constructor(private readonly grading: GradingService) {}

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
  }
}
