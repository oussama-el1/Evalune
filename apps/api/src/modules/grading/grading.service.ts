// Owner: Member 3
import { HttpStatus, Injectable } from '@nestjs/common'
import type {
  ExamStatus,
  ExamType,
  GradingChoiceQuestionIssue,
  GradingOverviewResponse,
  QcmQuestionSummary,
  QcmSummaryResponse,
  RegradeQcmResponse,
  AttemptSimilarityItem,
} from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import type { AttemptSubmitted } from '../../common/events'
import type { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { AuditService } from '../access-control/audit.service'
import { ExamSessionsService } from '../exam-sessions/exam-sessions.service'
import { ExamsService, type ExamAccessInfo } from '../exams/exams.service'
import { IntegrityService } from '../integrity/integrity.service'
import { InvitationsService } from '../invitations/invitations.service'
import { OrganizationsService } from '../organizations/organizations.service'
import { UsersService } from '../users/users.service'
import { loadIntegrityPreview } from './integrity-preview'
import type { CorrectAnswerKeyDto } from './dto/correct-answer-key.dto'
import {
  assertGradable,
  GradingDataService,
  invalid,
  isChoiceRow,
  isShortRow,
  notFound,
  type ChoiceQuestionRow,
} from './grading-data'
import { isChoiceQuestion, roundScore, scoreChoice } from './qcm-scoring'
import { ShortAnswerGradingService } from './short-answer-grading.service'
import { SimilarAnswersService } from './similar-answers.service'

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

/** The grading index lists exams that can have submissions (design TeacherGradingIndex). */
const INDEX_STATUSES: readonly ExamStatus[] = ['open', 'closed', 'in_review']
/** A wrong option picked by at least this share of submissions suggests a wrong key (features.md). */
const SUSPECT_KEY_SHARE = 0.5
/** ...once at least this many students submitted, so one or two answers don't raise a warning. */
const SUSPECT_KEY_MIN_SUBMISSIONS = 3

interface GradeRow {
  answerId: string
  attemptId: string
  questionId: string
  score: number
}

@Injectable()
export class GradingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly data: GradingDataService,
    private readonly exams: ExamsService,
    private readonly sessions: ExamSessionsService,
    private readonly invitations: InvitationsService,
    private readonly integrity: IntegrityService,
    private readonly organizations: OrganizationsService,
    private readonly shortAnswers: ShortAnswerGradingService,
    private readonly similar: SimilarAnswersService,
    private readonly users: UsersService,
  ) {}

  /** GET /grading/exams: the teacher's own exams, in organizations they still belong to. */
  async listExams(teacherId: string): Promise<GradingExamSummary[]> {
    const organizationIds = (await this.organizations.listForUser(teacherId)).map((organization) => organization.id)
    const exams = await this.exams.listOwnedSummaries(teacherId, organizationIds, INDEX_STATUSES)
    const examIds = exams.map((exam) => exam.id)
    const [submitted, eligible, toReview] = await Promise.all([
      this.sessions.countSubmitted(examIds),
      this.invitations.countEligible(examIds),
      this.countShortAnswersToReview(examIds),
    ])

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
      submittedCount: submitted.get(exam.id) ?? 0,
      studentCount: eligible.get(exam.id) ?? 0,
      pendingReviewCount: toReview.get(exam.id) ?? 0,
    }))
  }

  /** GET /exams/{examId}/grading: counts and the first thing that needs the teacher. */
  async getOverview(examId: string): Promise<GradingOverviewResponse> {
    const { exam, submittedCount, studentCount } = await this.data.examSummary(examId)
    const questions = await this.data.examQuestions(examId)
    const choiceQuestions = questions.filter(isChoiceRow)
    const shortQuestionIds = questions.filter(isShortRow).map((row) => row.questionId)
    const [summaries, shortAnswers, similarAnswerCount, integrityCases] = await Promise.all([
      this.summarizeChoiceQuestions(examId, choiceQuestions),
      this.shortAnswers.overviewCounts(examId, shortQuestionIds),
      this.similar.countOpen(examId),
      loadIntegrityPreview(this.integrity, this.sessions, this.users, examId),
    ])

    return {
      exam,
      submittedCount,
      studentCount,
      autoGradedQuestionCount: choiceQuestions.length,
      totalQuestionCount: questions.length,
      choiceQuestionIssue: worstIssue(summaries),
      shortAnswerQuestionCount: shortQuestionIds.length,
      ...shortAnswers,
      similarAnswerCount,
      shortAnswerQuestionNumbers: questions.filter(isShortRow).map((row) => row.number),
      integrityCaseCount: integrityCases.length,
      integrityCases,
    }
  }

  /**
   * For Member 4's integrity report (US-37, architecture.md "grading" exports): the similar-answer pairs that
   * involve this attempt, highest score first, with the other student and the decision. No answer texts.
   */
  listSimilarityForAttempt(attemptId: string): Promise<AttemptSimilarityItem[]> {
    return this.similar.listForAttempt(attemptId)
  }

  /** GET /exams/{examId}/grading/qcm: per question, the correct rate and what students picked. */
  async getQcmSummary(examId: string): Promise<QcmSummaryResponse> {
    const exam = await this.data.examHeader(examId)
    const choiceQuestions = (await this.data.examQuestions(examId)).filter(isChoiceRow)
    return { exam, questions: await this.summarizeChoiceQuestions(examId, choiceQuestions) }
  }

  /**
   * `attempt.submitted` (US-34): scores every choice answer against the frozen key.
   * Safe to run twice for the same attempt: one grade per answer (G1), and the same score again.
   */
  async gradeSubmission(event: AttemptSubmitted): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      const questions = new Map(
        (await this.data.examQuestions(event.examId, tx)).filter(isChoiceRow).map((row) => [row.questionId, row.question]),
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

    const question = (await this.data.examQuestion(exam.id, questionId))?.question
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
      'Answer-key correction is not available yet. Scores keep the key the exam was published with.',
    )
  }

  private async regradeInTransaction(
    tx: Prisma.TransactionClient,
    exam: Pick<ExamAccessInfo, 'id' | 'organizationId'>,
    actorId: string,
    scope: { questionId?: string; reason?: string } = {},
  ): Promise<RegradeQcmResponse> {
    const questions = new Map(
      (await this.data.examQuestions(exam.id, tx))
        .filter(isChoiceRow)
        .filter((row) => !scope.questionId || row.questionId === scope.questionId)
        .map((row) => [row.questionId, row.question]),
    )
    const answers = await this.sessions.listAnswers(exam.id, [...questions.keys()], tx)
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
    // Exam row first, like every attempt write, so grading never deadlocks with a save or a submit.
    await this.exams.lockForSession(tx, examId)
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

  /** Per exam, short answers with a suggestion row that no teacher has confirmed yet. */
  private async countShortAnswersToReview(examIds: string[]): Promise<Map<string, number>> {
    if (examIds.length === 0) return new Map()
    const rows = await this.prisma.answerGrade.groupBy({
      by: ['examId'],
      where: { examId: { in: examIds }, aiStatus: { not: null }, confirmedAt: null },
      _count: { _all: true },
    })
    return new Map(rows.map((row) => [row.examId, row._count._all]))
  }

  private async summarizeChoiceQuestions(examId: string, questions: ChoiceQuestionRow[]): Promise<QcmQuestionSummary[]> {
    if (questions.length === 0) return []
    const questionIds = questions.map((row) => row.questionId)
    const [answers, grades, receivedCounts] = await Promise.all([
      this.sessions.listAnswers(examId, questionIds),
      this.prisma.answerGrade.findMany({
        where: { examId, questionId: { in: questionIds } },
        select: { questionId: true, finalScore: true },
      }),
      this.sessions.countReceivedQuestions(examId, questionIds),
    ])

    return questions.map(({ questionId, number, question }) => {
      const receivedCount = receivedCounts.get(questionId) ?? 0
      const share = (count: number) => (receivedCount === 0 ? 0 : Math.round((count / receivedCount) * 100))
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
      const suggestedOptionId = suspect && receivedCount >= SUSPECT_KEY_MIN_SUBMISSIONS &&
        suspect.count / receivedCount >= SUSPECT_KEY_SHARE ? suspect.id : null

      return {
        id: questionId,
        examId,
        questionNumber: number,
        questionText: question.text,
        type: question.type,
        points: question.points,
        partialCredit: question.partialCredit,
        submittedCount: receivedCount,
        correctRate: share(fullCount),
        averageScore: receivedCount === 0 ? 0 : roundScore(total / receivedCount),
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

  async listSimilarityEvidenceForAttempt(tx: Prisma.TransactionClient, examId: string, attemptId: string)
{
    return tx.similarityPair.findMany({
        where: {
            examId,
            OR: [
                { answerA: { attemptId } },
                { answerB: { attemptId } }
            ]
        },
        select: { id: true, createdAt: true, score: true, status: true }
    })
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
    message: `Only ${summary.correctRate}% chose the keyed answer, while ${share}% chose option ${optionLetter(summary, summary.suggestedOptionId!)}.`,
  }
}

/** The option as students saw it in the design: A, B, C… in frozen order (ids are internal). */
function optionLetter(summary: QcmQuestionSummary, optionId: string): string {
  const index = summary.answerDistribution.findIndex((row) => row.optionId === optionId)
  return index < 0 || index > 25 ? optionId : String.fromCharCode(65 + index)
}


