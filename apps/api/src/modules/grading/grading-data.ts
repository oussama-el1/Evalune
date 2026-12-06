// Owner: Member 3
// Reads and rules shared by QCM grading (US-34) and short-answer review (US-35).
// Other modules' data comes only through their services (architecture.md: no module reads another's tables).
import { HttpStatus, Injectable } from '@nestjs/common'
import type { ExamStatus, GradingExamHeader } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import type { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { ExamSessionsService } from '../exam-sessions/exam-sessions.service'
import { ExamsService, type ExamSummary } from '../exams/exams.service'
import { InvitationsService } from '../invitations/invitations.service'
import { isChoiceQuestion, parseFrozenQuestion, type FrozenChoiceQuestion, type FrozenQuestion } from './qcm-scoring'

export type Db = Prisma.TransactionClient | PrismaService

/** Scores may change while answers come in and during review; never after results are published (G2). */
export const GRADABLE_STATUSES: readonly ExamStatus[] = ['open', 'closed', 'in_review']

export interface ExamQuestionRow {
  questionId: string
  number: number
  question: FrozenQuestion
}

export interface ChoiceQuestionRow extends ExamQuestionRow {
  question: FrozenChoiceQuestion
}

export interface ExamGradingSummary {
  exam: GradingExamHeader
  submittedCount: number
  /** Eligible invitations (InvitationsService.countEligible), like the Exams and Invitations pages. */
  studentCount: number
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

export function toGradingHeader(summary: ExamSummary): GradingExamHeader {
  return {
    id: summary.id,
    organizationId: summary.organizationId,
    title: summary.title,
    status: summary.status,
    type: summary.type,
    code: summary.code,
    windowStartsAt: summary.windowStartsAt?.toISOString() ?? null,
    windowEndsAt: summary.windowEndsAt?.toISOString() ?? null,
  }
}

/** The exam data every grading screen needs, read through the Exams, ExamSessions and Invitations services. */
@Injectable()
export class GradingDataService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exams: ExamsService,
    private readonly sessions: ExamSessionsService,
    private readonly invitations: InvitationsService,
  ) {}

  /** The exam's questions in order, from the copy frozen at publish (E1); never from the bank. */
  async examQuestions(examId: string, tx?: Prisma.TransactionClient): Promise<ExamQuestionRow[]> {
    const rows = await this.exams.frozenSelection(tx ?? this.prisma, examId)
    return rows.flatMap((row, index) => {
      const question = parseFrozenQuestion(row.frozen)
      return question ? [{ questionId: row.questionId, number: index + 1, question }] : []
    })
  }

  async examQuestion(examId: string, questionId: string): Promise<ExamQuestionRow | null> {
    return (await this.examQuestions(examId)).find((row) => row.questionId === questionId) ?? null
  }

  async examHeader(examId: string): Promise<GradingExamHeader> {
    const summary = await this.exams.getSummary(examId)
    if (!summary) throw notFound('Exam not found.')
    return toGradingHeader(summary)
  }

  /** The header with how many students submitted and were invited. */
  async examSummary(examId: string): Promise<ExamGradingSummary> {
    const [exam, submitted, eligible] = await Promise.all([
      this.examHeader(examId),
      this.sessions.countSubmitted([examId]),
      this.invitations.countEligible([examId]),
    ])
    return { exam, submittedCount: submitted.get(examId) ?? 0, studentCount: eligible.get(examId) ?? 0 }
  }
}
