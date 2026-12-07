import { computeAttemptResult } from './results-scoring'
// Owner: Member 3
import { Injectable, Optional } from '@nestjs/common'
import { EventEmitter2 } from '@nestjs/event-emitter'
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
import type { AttemptSubmitted } from '../../common/events'
import { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { AuditService } from '../access-control/audit.service'
import { ExamSessionsService } from '../exam-sessions/exam-sessions.service'
import { ExamsService, type ExamAccessInfo } from '../exams/exams.service'
import { FilesService } from '../files/files.service'
import { IntegrityService } from '../integrity/integrity.service'
import { InvitationsService } from '../invitations/invitations.service'
import { OrganizationsService } from '../organizations/organizations.service'
import { QuestionsService } from '../questions/questions.service'
import { UsersService } from '../users/users.service'
import { SCORES_CHANGED, type ScoresChanged } from './grading-events'
import { loadIntegrityPreview } from './integrity-preview'
import type { CorrectAnswerKeyDto } from './dto/correct-answer-key.dto'
import {
  assertGradable,
  GRADABLE_STATUSES,
  GradingDataService,
  isChoiceRow,
  isShortRow,
  notFound,
  type ChoiceQuestionRow,
} from './grading-data'
import { roundScore, scoreChoice } from './qcm-scoring'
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
    private readonly questions: QuestionsService,
    private readonly files: FilesService,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  /** GET /grading/exams: the teacher's own exams, in organizations they still belong to. */
  async listExams(teacherId: string, organizationId?: string): Promise<GradingExamSummary[]> {
    const organizationIds = await this.organizations.scopeForUser(teacherId, organizationId)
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
      // Lock before reading the key. A delayed submission event must not change published scores.
      const exam = await this.exams.lockForSession(tx, event.examId)
      if (!exam || !GRADABLE_STATUSES.includes(exam.status)) return 0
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
      await this.data.reconcileReviewLocked(tx, exam)
      return rows.length
    })
  }

  /** POST /exams/{examId}/grading/qcm/regrade: recomputes every submitted choice answer from the frozen key. */
  async regradeQcm(exam: ExamAccessInfo, actorId: string): Promise<RegradeQcmResponse> {
    const response = await this.prisma.$transaction(async (tx) => {
      const locked = await this.lockGradingAccess(tx, exam.id, actorId)
      return this.regradeInTransaction(tx, locked, actorId)
    })
    this.events?.emit(SCORES_CHANGED, { examId: exam.id } satisfies ScoresChanged)
    return response
  }

  /**
   * PATCH /questions/{questionId}/answer-key: correct the key of one question of a graded exam, then
   * regrade its answers in the same transaction, so a score never uses an old key.
   */
  async correctAnswerKey(questionId: string, dto: CorrectAnswerKeyDto, actorId: string): Promise<RegradeQcmResponse> {
    const response = await this.prisma.$transaction(async (tx) => {
      const exam = await this.lockGradingAccess(tx, dto.examId, actorId)
      await this.exams.assertQuestionAssociation(tx, exam.id, questionId)
      const key = { correctOptionIds: dto.correctOptionIds }
      await this.questions.updateAnswerKey(tx, questionId, key, dto.reason, actorId)
      await this.exams.updateFrozenAnswerKey(tx, exam.id, questionId, key)
      return this.regradeInTransaction(tx, exam, actorId, { questionId, reason: dto.reason })
    })
    // After the commit: the corrected key changed the scores (live statistics refresh).
    this.events?.emit(SCORES_CHANGED, { examId: dto.examId } satisfies ScoresChanged)
    return response
  }

  private async lockGradingAccess(tx: Prisma.TransactionClient, examId: string, actorId: string) {
    const exam = await this.exams.lockForSession(tx, examId)
    if (!exam || exam.ownerId !== actorId) throw notFound('Exam not found.')
    await this.organizations.assertPublicationAccess(tx, exam.organizationId, actorId)
    assertGradable(exam.status)
    return exam
  }

  private async regradeInTransaction(
    tx: Prisma.TransactionClient,
    exam: Pick<ExamAccessInfo, 'id' | 'organizationId' | 'status'> & { archivedAt: Date | null },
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
    await this.data.reconcileReviewLocked(tx, exam)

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

  /** Closure can occur after the final grade has already been written. */
  async reconcileClosedExam(examId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const exam = await this.exams.lockForSession(tx, examId)
      if (exam) await this.data.reconcileReviewLocked(tx, exam)
    })
  }

  /**
   * One AnswerGrade per answer (G1). A QCM grade's final score follows its automatic score, unless a
   * teacher confirmed a different score: then only the automatic score changes.
   * The caller holds the parent Exam lock from before reading the frozen key.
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

    return questions.map(({ questionId, number, question, imageFileId }) => {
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
        imageUrl: imageFileId ? this.files.getDownloadUrl(imageFileId) : null,
      }
    })
  }

  async readIntegrityScore(tx: Prisma.TransactionClient, examId: string, attemptId: string) {
    const published = await tx.attemptResult.findUnique({
      where: { attemptId, examId }, select: { totalScore: true, maxScore: true },
    })
    if (published) return { total: published.totalScore.toNumber(), max: published.maxScore.toNumber() }
    const inputs = await this.sessions.readSubmittedAttemptScoreInputs(tx, examId, attemptId)
    if (!inputs?.attemptQuestions.length) return null
    const selection = await this.exams.frozenSelection(tx, examId)
    const byId = new Map(selection.map((row) => [row.id, row]))
    const assigned = inputs.attemptQuestions.map(({ examQuestionId }) => byId.get(examQuestionId))
    const points = new Map<string, number>()
    const shortQuestions = new Set<string>()
    for (const question of assigned) {
      const frozen = question?.frozen
      if (!question || !frozen || typeof frozen !== 'object' || Array.isArray(frozen) || typeof frozen.points !== 'number') return null
      points.set(question.questionId, frozen.points)
      if (frozen.type === 'short') shortQuestions.add(question.questionId)
    }
    const grades = await tx.answerGrade.findMany({
      where: { examId, attemptId }, select: { answerId: true, finalScore: true, confirmedAt: true },
    })
    const byAnswer = new Map(grades.map((grade) => [grade.answerId, grade]))
    const finalScores = new Map<string, number>()
    for (const { id, questionId } of inputs.answers) {
      if (!points.has(questionId)) continue
      const grade = byAnswer.get(id)
      if (!grade?.finalScore || (shortQuestions.has(questionId) && !grade.confirmedAt)) return null
      finalScores.set(questionId, grade.finalScore.toNumber())
    }
    const { totalScore, maxScore } = computeAttemptResult({
      attemptId, studentId: inputs.studentId, questionIds: [...points.keys()], points, finalScores,
    })
    return { total: totalScore, max: maxScore }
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


