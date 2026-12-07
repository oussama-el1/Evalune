// Owner: Member 3
// Reads and rules shared by QCM grading (US-34) and short-answer review (US-35).
// Other modules' data comes only through their services (architecture.md: no module reads another's tables).
import { HttpStatus, Injectable } from '@nestjs/common'
import type { GradingExamHeader } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import type { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { ExamSessionsService } from '../exam-sessions/exam-sessions.service'
import { ExamsService, type ExamSummary } from '../exams/exams.service'
import { InvitationsService } from '../invitations/invitations.service'
import { isChoiceQuestion, parseFrozenQuestion, type FrozenChoiceQuestion, type FrozenQuestion } from './qcm-scoring'

export type Db = Prisma.TransactionClient | PrismaService

/** Scores may change while answers come in and during review; never after results are published (G2). */
export { assertGradableExam as assertGradable, GRADABLE_EXAM_STATUSES as GRADABLE_STATUSES } from '../exams/exams.service'

export interface ExamQuestionRow {
  questionId: string
  number: number
  question: FrozenQuestion
  imageFileId: string | null
}

export interface ChoiceQuestionRow extends ExamQuestionRow {
  question: FrozenChoiceQuestion
}

type ReadinessGrade = { answerId: string; finalScore: unknown; confirmedAt: Date | null }

/** Unanswered questions have no Answer row and continue to score zero. */
export function gradingReadiness(
  questions: ExamQuestionRow[], answers: { id: string; questionId: string }[], grades: ReadinessGrade[],
) {
  const types = new Map(questions.map(({ questionId, question }) => [questionId, question.type]))
  const byAnswer = new Map(grades.map((grade) => [grade.answerId, grade]))
  let missingGrades = 0
  let shortAnswerCount = 0
  let confirmedShort = 0
  for (const answer of answers) {
    const grade = byAnswer.get(answer.id)
    const scored = grade?.finalScore != null
    if (types.get(answer.questionId) !== 'short') {
      if (!scored) missingGrades++
      continue
    }
    // A short answer waiting for the teacher counts only as unconfirmed, not as missing a score.
    shortAnswerCount++
    if (!grade) missingGrades++
    if (scored && grade.confirmedAt !== null) confirmedShort++
  }
  return { missingGrades, shortAnswerCount, confirmedShort, ready: missingGrades === 0 && shortAnswerCount === confirmedShort }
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

  /** Caller holds the Exam row lock. Closed is the only state this operation can advance. */
  async reconcileReviewLocked(tx: Prisma.TransactionClient, exam: { id: string; status: string; archivedAt: Date | null }): Promise<void> {
    if (exam.status !== 'closed' || exam.archivedAt) return
    const submitted = await this.sessions.countSubmitted([exam.id], tx)
    if (!submitted.get(exam.id)) return
    const questions = await this.examQuestions(exam.id, tx)
    if (questions.length === 0) return
    const answers = await this.sessions.listAnswers(exam.id, questions.map((row) => row.questionId), tx)
    const grades = await tx.answerGrade.findMany({
      where: { examId: exam.id }, select: { answerId: true, finalScore: true, confirmedAt: true },
    })
    if (gradingReadiness(questions, answers, grades).ready) await this.exams.markInReview(tx, exam.id)
  }

  /** The exam's questions in order, from the copy frozen at publish (E1); never from the bank. */
  async examQuestions(examId: string, tx?: Prisma.TransactionClient): Promise<ExamQuestionRow[]> {
    const rows = await this.exams.frozenSelection(tx ?? this.prisma, examId)
    return rows.flatMap((row, index) => {
      const question = parseFrozenQuestion(row.frozen)
      return question ? [{ questionId: row.questionId, number: index + 1, question, imageFileId: row.imageFileId ?? null }] : []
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
