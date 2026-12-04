// Owner: Member 3
import { HttpStatus, Injectable } from '@nestjs/common'
import type {
  ExamStatus,
  ExamType,
  GradingChoiceQuestionIssue,
  GradingExamHeader,
  GradingOverviewResponse,
  QcmQuestionSummary,
  QcmSummaryResponse,
  RegradeQcmResponse,
} from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import type { AttemptSubmitted } from '../../common/events'
import type { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { AuditService } from '../access-control/audit.service'
import { ExamsService, type ExamAccessInfo } from '../exams/exams.service'
import { OrganizationsService } from '../organizations/organizations.service'
import type { CorrectAnswerKeyDto } from './dto/correct-answer-key.dto'
import {
  isChoiceQuestion,
  parseFrozenQuestion,
  roundScore,
  scoreChoice,
  type FrozenChoiceQuestion,
  type FrozenQuestion,
} from './qcm-scoring'

export interface GradingExamSummary {
  id: string
  title: string
  status: ExamStatus
  type: ExamType
  code: string | null
  windowStartsAt: string | null
  windowEndsAt: string | null
  scheduledDate: string
  submittedCount: number
  studentCount: number
  pendingReviewCount: number
}

/** Scores may change while answers come in and during review; never after results are published (G2). */
const GRADABLE_STATUSES: readonly ExamStatus[] = ['open', 'closed', 'in_review']
/** Invitation statuses that count as "a student of this exam". */
const STUDENT_INVITATION_STATUSES = ['invited', 'opened', 'joined'] as const
/** A wrong option picked by at least this share of submissions suggests a wrong key (features.md). */
const SUSPECT_KEY_SHARE = 0.5
/** ...once at least this many students submitted, so one or two answers don't raise a warning. */
const SUSPECT_KEY_MIN_SUBMISSIONS = 3

type Db = Prisma.TransactionClient | PrismaService

interface ExamQuestionRow {
  questionId: string
  number: number
  question: FrozenQuestion
}

interface ChoiceQuestionRow extends ExamQuestionRow {
  question: FrozenChoiceQuestion
}

interface GradeRow {
  answerId: string
  attemptId: string
  questionId: string
  score: number
}

const notFound = (message: string) => new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', message)
const invalid = (field: string, message: string) =>
  new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Some fields are invalid.', {
    fieldErrors: { [field]: [message] },
  })

@Injectable()
export class GradingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly exams: ExamsService,
    private readonly organizations: OrganizationsService,
  ) {}

  async listExams(teacherId: string): Promise<GradingExamSummary[]> {
    const exams = await this.prisma.exam.findMany({
      where: {
        ownerId: teacherId,
        archivedAt: null,
        status: { in: ['published', 'open', 'closed', 'in_review'] },
        organization: { memberships: { some: { userId: teacherId } } },
      },
      orderBy: [{ windowStartsAt: 'desc' }, { createdAt: 'desc' }],
      select: {
        id: true,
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
            answerGrades: { where: { aiStatus: { not: null }, confirmedAt: null } },
          },
        },
      },
    })

    return exams.map((exam) => ({
      id: exam.id,
      title: exam.title,
      status: exam.status,
      type: exam.type,
      code: exam.code,
      windowStartsAt: exam.windowStartsAt?.toISOString() ?? null,
      windowEndsAt: exam.windowEndsAt?.toISOString() ?? null,
      scheduledDate: exam.windowStartsAt
        ? exam.windowStartsAt.toLocaleDateString('en-GB', {
            weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
          })
        : 'Not scheduled',
      submittedCount: exam._count.attempts,
      studentCount: exam._count.invitations,
      pendingReviewCount: exam._count.answerGrades,
    }))
  }

  /** GET /exams/{examId}/grading: counts and the first thing that needs the teacher. */
  async getOverview(examId: string): Promise<GradingOverviewResponse> {
    const { exam, submittedCount, studentCount } = await this.loadExam(examId)
    const questions = await this.loadExamQuestions(this.prisma, examId)
    const choiceQuestions = questions.filter(isChoiceRow)
    const summaries = await this.summarizeChoiceQuestions(examId, choiceQuestions, submittedCount)

    return {
      exam,
      submittedCount,
      studentCount,
      autoGradedQuestionCount: choiceQuestions.length,
      totalQuestionCount: questions.length,
      choiceQuestionIssue: worstIssue(summaries),
    }
  }

  /** GET /exams/{examId}/grading/qcm: per question, the correct rate and what students picked. */
  async getQcmSummary(examId: string): Promise<QcmSummaryResponse> {
    const { exam, submittedCount } = await this.loadExam(examId)
    const choiceQuestions = (await this.loadExamQuestions(this.prisma, examId)).filter(isChoiceRow)
    return { exam, questions: await this.summarizeChoiceQuestions(examId, choiceQuestions, submittedCount) }
  }

  /**
   * `attempt.submitted` (US-34): scores every choice answer against the frozen key.
   * Safe to run twice for the same attempt: one grade per answer (G1), and the same score again.
   */
  async gradeSubmission(event: AttemptSubmitted): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      const questions = new Map(
        (await this.loadExamQuestions(tx, event.examId)).filter(isChoiceRow).map((row) => [row.questionId, row.question]),
      )
      const rows = event.answers.flatMap((answer): GradeRow[] => {
        const question = questions.get(answer.questionId)
        return question
          ? [{ answerId: answer.answerId, attemptId: event.attemptId, questionId: answer.questionId, score: scoreChoice(question, answer.selectedOptionIds) }]
          : []
      })
      await this.writeGrades(tx, event.examId, rows)
      return rows.length
    })
  }

  /** POST /exams/{examId}/grading/qcm/regrade: recomputes every submitted choice answer from the frozen key. */
  async regradeQcm(exam: ExamAccessInfo, actorId: string): Promise<RegradeQcmResponse> {
    assertGradable(exam.status)
    return this.prisma.$transaction((tx) => this.regradeInTransaction(tx, exam, actorId))
  }

  /**
   * PATCH /questions/{questionId}/answer-key: correct the key of one question of a graded exam, then
   * regrade its answers in the same transaction, so a score never uses an old key.
   */
  async correctAnswerKey(questionId: string, dto: CorrectAnswerKeyDto, actorId: string): Promise<RegradeQcmResponse> {
    // Same answers as ExamOwnerGuard: the exam id is in the body here, not in the path.
    const exam = await this.exams.getAccessInfo(dto.examId)
    if (!exam || exam.ownerId !== actorId) throw notFound('Exam not found.')
    if (!(await this.organizations.getMembership(exam.organizationId, actorId))) throw notFound('Exam not found.')
    await this.organizations.requireWritable(exam.organizationId)

    const row = await this.prisma.examQuestion.findUnique({
      where: { examId_questionId: { examId: exam.id, questionId } },
      select: { frozen: true },
    })
    const question = row && parseFrozenQuestion(row.frozen)
    if (!question) throw notFound('Question not found in this exam.')
    assertGradable(exam.status)

    if (!isChoiceQuestion(question)) throw invalid('correctOptionIds', 'Short-answer questions have no option key.')
    const optionIds = new Set(question.options.map((option) => option.id))
    if (dto.correctOptionIds.some((id) => !optionIds.has(id))) {
      throw invalid('correctOptionIds', 'Pick options of this question.')
    }
    if (question.type === 'qcm_single' && dto.correctOptionIds.length !== 1) {
      throw invalid('correctOptionIds', 'Pick exactly one option for a single-answer question.')
    }
    if (sameIds(dto.correctOptionIds, question.correctOptionIds)) {
      throw invalid('correctOptionIds', 'This is already the answer key.')
    }

    // TODO(Member 2, G4): the key lives in Member 2's tables, so Grading may not write it itself. When
    // QuestionsService.updateAnswerKey and ExamsService.updateFrozenAnswerKey exist (docs/architecture.md),
    // replace the throw below with:
    //   return this.prisma.$transaction(async (tx) => {
    //     await this.questions.updateAnswerKey(tx, questionId, { correctOptionIds: dto.correctOptionIds }, dto.reason, actorId)
    //     await this.exams.updateFrozenAnswerKey(tx, exam.id, questionId, { correctOptionIds: dto.correctOptionIds })
    //     return this.regradeInTransaction(tx, exam, actorId, { questionId, reason: dto.reason })
    //   })
    throw new AppError(
      HttpStatus.NOT_IMPLEMENTED,
      'NOT_IMPLEMENTED',
      'Answer-key correction is not available yet. Use the question bank, then regrade.',
    )
  }

  private async regradeInTransaction(
    tx: Prisma.TransactionClient,
    exam: Pick<ExamAccessInfo, 'id' | 'organizationId'>,
    actorId: string,
    scope: { questionId?: string; reason?: string } = {},
  ): Promise<RegradeQcmResponse> {
    const questions = new Map(
      (await this.loadExamQuestions(tx, exam.id))
        .filter(isChoiceRow)
        .filter((row) => !scope.questionId || row.questionId === scope.questionId)
        .map((row) => [row.questionId, row.question]),
    )
    const answers = questions.size === 0 ? [] : await tx.answer.findMany({
      where: { questionId: { in: [...questions.keys()] }, attempt: { examId: exam.id, submittedAt: { not: null } } },
      select: { id: true, attemptId: true, questionId: true, selectedOptionIds: true },
    })
    const rows = answers.map((answer) => ({
      answerId: answer.id,
      attemptId: answer.attemptId,
      questionId: answer.questionId,
      score: scoreChoice(questions.get(answer.questionId)!, answer.selectedOptionIds),
    }))
    await this.writeGrades(tx, exam.id, rows)

    // Grade history comes from the audit log (G3).
    await this.audit.record(tx, {
      action: 'grading.qcm_regraded',
      actorId,
      targetType: 'exam',
      targetId: exam.id,
      organizationId: exam.organizationId,
      details: {
        regradedCount: rows.length,
        ...(scope.questionId && { questionId: scope.questionId }),
        ...(scope.reason && { reason: scope.reason }),
      },
    })
    return { regradedCount: rows.length }
  }

  /**
   * One AnswerGrade per answer (G1). A QCM grade's final score follows its automatic score, unless a
   * teacher confirmed a different score: then only the automatic score changes.
   */
  private async writeGrades(tx: Prisma.TransactionClient, examId: string, rows: GradeRow[]): Promise<void> {
    if (rows.length === 0) return
    const created = await tx.answerGrade.createMany({
      data: rows.map((row) => ({
        answerId: row.answerId,
        attemptId: row.attemptId,
        examId,
        questionId: row.questionId,
        autoScore: row.score,
        finalScore: row.score,
      })),
      skipDuplicates: true,
    })
    if (created.count === rows.length) return

    const answerIdsByScore = new Map<number, string[]>()
    for (const row of rows) answerIdsByScore.set(row.score, [...(answerIdsByScore.get(row.score) ?? []), row.answerId])
    for (const [score, answerIds] of answerIdsByScore) {
      await tx.answerGrade.updateMany({
        where: { answerId: { in: answerIds }, confirmedAt: null },
        data: { autoScore: score, finalScore: score },
      })
      await tx.answerGrade.updateMany({
        where: { answerId: { in: answerIds }, confirmedAt: { not: null } },
        data: { autoScore: score },
      })
    }
  }

  private async loadExam(examId: string): Promise<{ exam: GradingExamHeader; submittedCount: number; studentCount: number }> {
    const exam = await this.prisma.exam.findUnique({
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

  /** The exam's questions in order, from the copy frozen at publish (E1); never from the bank. */
  private async loadExamQuestions(db: Db, examId: string): Promise<ExamQuestionRow[]> {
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

  private async summarizeChoiceQuestions(
    examId: string,
    questions: ChoiceQuestionRow[],
    submittedCount: number,
  ): Promise<QcmQuestionSummary[]> {
    if (questions.length === 0) return []
    const questionIds = questions.map((row) => row.questionId)
    const [answers, grades] = await Promise.all([
      this.prisma.answer.findMany({
        where: { questionId: { in: questionIds }, attempt: { examId, submittedAt: { not: null } } },
        select: { questionId: true, selectedOptionIds: true },
      }),
      this.prisma.answerGrade.findMany({
        where: { examId, questionId: { in: questionIds } },
        select: { questionId: true, finalScore: true },
      }),
    ])
    const share = (count: number) => (submittedCount === 0 ? 0 : Math.round((count / submittedCount) * 100))

    return questions.map(({ questionId, number, question }) => {
      const picks = new Map<string, number>()
      for (const answer of answers) {
        if (answer.questionId !== questionId) continue
        for (const id of new Set(answer.selectedOptionIds)) picks.set(id, (picks.get(id) ?? 0) + 1)
      }
      const scores = grades.filter((grade) => grade.questionId === questionId).map((grade) => grade.finalScore?.toNumber() ?? 0)
      const fullCount = scores.filter((score) => score >= question.points).length
      const total = scores.reduce((sum, score) => sum + score, 0)

      const key = new Set(question.correctOptionIds)
      const [suspect] = question.options
        .filter((option) => !key.has(option.id))
        .map((option) => ({ id: option.id, count: picks.get(option.id) ?? 0 }))
        .sort((a, b) => b.count - a.count)
      const suggestedOptionId = suspect && submittedCount >= SUSPECT_KEY_MIN_SUBMISSIONS &&
        suspect.count / submittedCount >= SUSPECT_KEY_SHARE ? suspect.id : null

      return {
        id: questionId,
        examId,
        questionNumber: number,
        questionText: question.text,
        type: question.type,
        points: question.points,
        partialCredit: question.partialCredit,
        submittedCount,
        correctRate: share(fullCount),
        averageScore: submittedCount === 0 ? 0 : roundScore(total / submittedCount),
        suggestedOptionId,
        answerDistribution: question.options.map((option) => ({
          optionId: option.id,
          optionText: option.text,
          chosenPercentage: share(picks.get(option.id) ?? 0),
          isAnswerKey: key.has(option.id),
        })),
      }
    })
  }
}

function isChoiceRow(row: ExamQuestionRow): row is ChoiceQuestionRow {
  return isChoiceQuestion(row.question)
}

function assertGradable(status: ExamStatus): void {
  if (!GRADABLE_STATUSES.includes(status)) {
    throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Scores can change only while the exam is Open, Closed or In review.')
  }
}

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  const set = new Set(a)
  return set.size === new Set(b).size && b.every((id) => set.has(id))
}

/** The suspect key with the largest share of students on one wrong option. */
function worstIssue(summaries: QcmQuestionSummary[]): GradingChoiceQuestionIssue | null {
  let worst: { summary: QcmQuestionSummary; share: number } | null = null
  for (const summary of summaries) {
    if (!summary.suggestedOptionId) continue
    const share = summary.answerDistribution.find((row) => row.optionId === summary.suggestedOptionId)?.chosenPercentage ?? 0
    if (!worst || share > worst.share) worst = { summary, share }
  }
  if (!worst) return null
  const { summary, share } = worst
  return {
    questionId: summary.id,
    questionNumber: summary.questionNumber,
    message: `${share}% of students chose option ${summary.suggestedOptionId}, which is not in the answer key.`,
  }
}
