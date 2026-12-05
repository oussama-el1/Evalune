// Owner: Member 3
// Reads and rules shared by QCM grading (US-34) and short-answer review (US-35).
import { HttpStatus } from '@nestjs/common'
import type { ExamStatus, GradingExamHeader } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import type { Prisma } from '../../generated/prisma/client'
import type { PrismaService } from '../../prisma/prisma.service'
import { isChoiceQuestion, parseFrozenQuestion, type FrozenChoiceQuestion, type FrozenQuestion } from './qcm-scoring'

export type Db = Prisma.TransactionClient | PrismaService

/** Scores may change while answers come in and during review; never after results are published (G2). */
export const GRADABLE_STATUSES: readonly ExamStatus[] = ['open', 'closed', 'in_review']
/**
 * Invitation statuses that count as "a student of this exam": the "Y" of "X/Y submitted". The team's definition
 * of eligible invitations (`eligibleInvitationCount` in openapi.yaml, `ELIGIBLE_STATUSES` in Member 1's
 * InvitationsService): denied and revoked are left out, a request waiting for approval counts. Keep the two equal,
 * so grading, results and analytics show the same number as the Exams and Invitations pages.
 * TODO(Member 1, C7): count through InvitationsService.countEligible(examIds) instead of reading the table.
 */
export const STUDENT_INVITATION_STATUSES = ['invited', 'opened', 'pending_approval', 'joined'] as const

export interface ExamQuestionRow {
  questionId: string
  number: number
  question: FrozenQuestion
}

export interface ChoiceQuestionRow extends ExamQuestionRow {
  question: FrozenChoiceQuestion
}

export const notFound = (message: string) => new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', message)
export const invalid = (field: string, message: string) =>
  new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Some fields are invalid.', {
    fieldErrors: { [field]: [message] },
  })

export function assertGradable(status: ExamStatus): void {
  if (!GRADABLE_STATUSES.includes(status)) {
    throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Scores can change only while the exam is Open, Closed or In review.')
  }
}

export function isChoiceRow(row: ExamQuestionRow): row is ChoiceQuestionRow {
  return isChoiceQuestion(row.question)
}

export function isShortRow(row: ExamQuestionRow): boolean {
  return row.question.type === 'short'
}

/** The exam's questions in order, from the copy frozen at publish (E1); never from the bank. */
export async function loadExamQuestions(db: Db, examId: string): Promise<ExamQuestionRow[]> {
  const rows = await db.examQuestion.findMany({
    where: { examId },
    orderBy: [{ position: 'asc' }, { id: 'asc' }],
    select: { questionId: true, frozen: true },
  })
  return rows.flatMap((row, index) => {
    const question = parseFrozenQuestion(row.frozen)
    return question ? [{ questionId: row.questionId, number: index + 1, question }] : []
  })
}

/** The header every grading screen shows, with how many students submitted and were invited. */
export async function loadExamSummary(
  db: Db,
  examId: string,
): Promise<{ exam: GradingExamHeader; submittedCount: number; studentCount: number }> {
  const exam = await db.exam.findUnique({
    where: { id: examId },
    select: {
      id: true,
      organizationId: true,
      title: true,
      status: true,
      type: true,
      code: true,
      windowStartsAt: true,
      windowEndsAt: true,
      _count: {
        select: {
          invitations: { where: { status: { in: [...STUDENT_INVITATION_STATUSES] } } },
          attempts: { where: { submittedAt: { not: null } } },
        },
      },
    },
  })
  if (!exam) throw notFound('Exam not found.')
  const { _count, windowStartsAt, windowEndsAt, ...header } = exam
  return {
    exam: { ...header, windowStartsAt: windowStartsAt?.toISOString() ?? null, windowEndsAt: windowEndsAt?.toISOString() ?? null },
    submittedCount: _count.attempts,
    studentCount: _count.invitations,
  }
}
