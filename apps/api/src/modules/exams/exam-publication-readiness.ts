import { HttpStatus } from '@nestjs/common'
import type { ExamType } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'

const MINUTE_MS = 60_000
const DEFAULT_LATE_JOIN_MINUTES = 15

/** Validate only Exam-owned persisted fields. Related modules perform their own checks. */
export function assertExamPublicationReady(exam: {
  title: string
  type: ExamType
  windowStartsAt: Date | null
  windowEndsAt: Date | null
  durationMinutes: number | null
  lateJoinMinutes: number | null
  drawCount: number | null
}, selectedQuestionCount: number, now: Date = new Date()): void {
  const fieldErrors: Record<string, string[]> = {}
  const invalid = (field: string, message: string) => { fieldErrors[field] = [message] }

  if (!exam.title.trim()) invalid('title', 'Title is required.')
  if (!validDate(exam.windowStartsAt)) invalid('windowStartsAt', 'Start is required.')
  if (!Number.isInteger(exam.durationMinutes) || exam.durationMinutes === null || exam.durationMinutes < 1) {
    invalid('durationMinutes', 'Duration must be a positive integer.')
  }
  if (selectedQuestionCount < 1) invalid('questionIds', 'Select at least one question.')
  if (validDate(exam.windowEndsAt) && exam.windowEndsAt <= now) {
    invalid('windowEndsAt', 'The exam entry window must still be open when published.')
  }
  if (exam.drawCount !== null && (
    !Number.isInteger(exam.drawCount) || exam.drawCount < 1 || exam.drawCount > selectedQuestionCount
  )) invalid('drawCount', 'Draw count must fit the selected questions.')

  if (exam.type === 'remote') {
    if (!validDate(exam.windowEndsAt) || (validDate(exam.windowStartsAt) && exam.windowEndsAt <= exam.windowStartsAt)) {
      invalid('windowEndsAt', 'End must follow start.')
    }
    if (exam.lateJoinMinutes !== null) invalid('lateJoinMinutes', 'Remote exams cannot use late joining.')
  } else if (exam.type === 'on_site') {
    const allowance = exam.lateJoinMinutes ?? DEFAULT_LATE_JOIN_MINUTES
    if (!Number.isInteger(allowance) || allowance < 1) invalid('lateJoinMinutes', 'Late joining must be a positive integer.')
    else if (exam.durationMinutes !== null && allowance > exam.durationMinutes) {
      invalid('lateJoinMinutes', 'Late joining cannot exceed the exam duration.')
    }
    if (!validDate(exam.windowStartsAt) || !validDate(exam.windowEndsAt)
      || exam.windowEndsAt.getTime() !== exam.windowStartsAt.getTime() + allowance * MINUTE_MS) {
      invalid('windowEndsAt', 'On-site entry closing must be derived from start and late joining.')
    }
  } else {
    invalid('type', 'Choose a valid exam type.')
  }

  if (Object.keys(fieldErrors).length) {
    throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Some fields are invalid.', { fieldErrors })
  }
}

function validDate(value: Date | null): value is Date {
  return value instanceof Date && Number.isFinite(value.getTime())
}
