// Owner: Member 3
import { Injectable, Logger, Optional } from '@nestjs/common'
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter'
import { ATTEMPT_SUBMITTED, type AttemptSubmitted } from '../../common/events'
import { SCORES_CHANGED, type ScoresChanged } from './grading-events'
import { GradingService } from './grading.service'
import { ShortAnswerGradingService } from './short-answer-grading.service'
import { SimilarAnswersService } from './similar-answers.service'

/**
 * Emitted by Member 2's exams module when an exam's window ends (architecture.md, domain events).
 * TODO(Member 2): nothing emits it yet. Use their `EXAM_CLOSED` constant from common/events.ts once it exists.
 */
export const EXAM_CLOSED_EVENT = 'exam.closed'

/**
 * On `attempt.submitted` (emitted by ExamSessions after its commit, M3):
 * - US-34: QCM answers are scored at once;
 * - US-35: short answers get a grade with `aiStatus = pending`, and an AI job is queued for each.
 * On `exam.closed`, US-36: a similar-answers check is queued (the teacher can also start one by hand).
 * A failure is logged, never thrown back into the submit. Regrade recomputes missing QCM scores; the
 * short-answer queue page creates any missing short-answer grade.
 */
@Injectable()
export class GradingListener {
  private readonly logger = new Logger(GradingListener.name)

  constructor(
    private readonly grading: GradingService,
    private readonly shortAnswers: ShortAnswerGradingService,
    private readonly similar: SimilarAnswersService,
    @Optional() private readonly events?: EventEmitter2,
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
    // The QCM scores now exist: live statistics can refresh (Analytics).
    this.events?.emit(SCORES_CHANGED, { examId: event.examId } satisfies ScoresChanged)
  }

  @OnEvent(EXAM_CLOSED_EVENT, { async: true })
  async onExamClosed(event: { examId: string }): Promise<void> {
    try {
      await this.similar.checkOnClose(event.examId)
    } catch (error) {
      this.logger.error(
        `Could not queue the similar-answers check of exam ${event.examId}`,
        error instanceof Error ? error.stack : String(error),
      )
    }
  }
}
