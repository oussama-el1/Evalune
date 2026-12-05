// Owner: Member 3
// US-38: the teacher publishes results (decisions G2, S4, L2, G11).
import { HttpStatus, Inject, Injectable } from '@nestjs/common'
import type {
  ExamStatus,
  PublicationCheck,
  PublishResultsResponse,
  ResultsExamSummary,
  ResultsNotificationPreview,
  ResultsPublicationResponse,
  ResultsVisibility,
} from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import type { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { AuditService } from '../access-control/audit.service'
import { ExamSessionsService } from '../exam-sessions/exam-sessions.service'
import { ExamsService, type ExamAccessInfo } from '../exams/exams.service'
import { IntegrityService } from '../integrity/integrity.service'
import { InvitationsService } from '../invitations/invitations.service'
import { NotificationsService } from '../notifications/notifications.service'
import { OrganizationsService } from '../organizations/organizations.service'
import { UsersService } from '../users/users.service'
import { GradingDataService, notFound } from './grading-data'
import { computeAttemptResult, scoreBands, type AttemptDecision, type ComputedResult } from './results-scoring'

/** Exam statuses shown in the results queue. */
const RESULTS_LIST_STATUSES: readonly ExamStatus[] = ['closed', 'in_review', 'results_published']

/**
 * Changes the exam's status to Results published. The `exams` table is Member 2's (L2), so Grading
 * asks Exams to do it, inside the publishing transaction.
 */
export interface ResultsExamStatus {
  markResultsPublished(tx: Prisma.TransactionClient, examId: string): Promise<void>
}
export const RESULTS_EXAM_STATUS = Symbol('RESULTS_EXAM_STATUS')

/**
 * TODO(Member 2, L2): `ExamsService.markResultsPublished(tx, examId)` does not exist yet. When it does,
 * in grading.module.ts replace `{ provide: RESULTS_EXAM_STATUS, useClass: PendingResultsExamStatus }` with
 *   { provide: RESULTS_EXAM_STATUS, useExisting: ExamsService }
 * and delete this class. Until then, publishing runs every check and then answers 501; the transaction
 * rolls back, so nothing is saved and nobody is notified.
 */
@Injectable()
export class PendingResultsExamStatus implements ResultsExamStatus {
  async markResultsPublished(): Promise<void> {
    throw new AppError(
      HttpStatus.NOT_IMPLEMENTED,
      'NOT_IMPLEMENTED',
      'Publishing results is not available yet: the exam status change (ExamsService.markResultsPublished) is missing.',
    )
  }
}

interface ExamRow {
  id: string
  organizationId: string
  ownerId: string
  title: string
  status: ExamStatus
  type: ResultsPublicationResponse['exam']['type']
  code: string | null
  windowStartsAt: Date | null
  windowEndsAt: Date | null
  resultsVisibility: ResultsVisibility
  resultsPublishedAt: Date | null
}

/** Everything the checklist, the preview and the publication need, read at one moment. */
interface Snapshot {
  exam: ExamRow
  results: ComputedResult[]
  /** Results already written by an earlier publication (G2: they never change). */
  existing: { totalScore: number; maxScore: number; finalScore: number; cancelled: boolean; publishedAt: Date }[]
  checks: PublicationCheck[]
}

@Injectable()
export class ResultsPublicationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly data: GradingDataService,
    private readonly exams: ExamsService,
    private readonly sessions: ExamSessionsService,
    private readonly invitations: InvitationsService,
    private readonly integrity: IntegrityService,
    private readonly organizations: OrganizationsService,
    private readonly users: UsersService,
    private readonly notifications: NotificationsService,
    @Inject(RESULTS_EXAM_STATUS) private readonly examStatus: ResultsExamStatus,
  ) {}

  /** GET /results/exams: the teacher's own exams that are closed, in review or published. */
  async listExams(teacherId: string): Promise<ResultsExamSummary[]> {
    const organizationIds = (await this.organizations.listForUser(teacherId)).map((organization) => organization.id)
    const exams = await this.exams.listOwnedSummaries(teacherId, organizationIds, RESULTS_LIST_STATUSES)
    const examIds = exams.map((exam) => exam.id)
    const [submitted, eligible, published] = await Promise.all([
      this.sessions.countSubmitted(examIds),
      this.invitations.countEligible(examIds),
      // When the results came out: the frozen rows' instant (G2), from Grading's own table.
      examIds.length === 0 ? [] : this.prisma.attemptResult.groupBy({
        by: ['examId'],
        where: { examId: { in: examIds } },
        _min: { publishedAt: true },
      }),
    ])
    const publishedAtOf = new Map(published.map((row) => [row.examId, row._min.publishedAt]))
    return exams.map((exam) => ({
      id: exam.id,
      title: exam.title,
      status: exam.status,
      type: exam.type,
      code: exam.code,
      windowStartsAt: exam.windowStartsAt?.toISOString() ?? null,
      windowEndsAt: exam.windowEndsAt?.toISOString() ?? null,
      submittedCount: submitted.get(exam.id) ?? 0,
      studentCount: eligible.get(exam.id) ?? 0,
      publishedAt: publishedAtOf.get(exam.id)?.toISOString() ?? null,
    }))
  }

  /** GET /exams/{examId}/results/publication: checklist, blockers, score bands and notification preview. */
  async getPublication(examId: string): Promise<ResultsPublicationResponse> {
    const snapshot = await this.loadSnapshot(examId)
    const published = isPublished(snapshot)
    const teacherName = await this.teacherName(snapshot.exam.ownerId)
    return {
      exam: {
        id: snapshot.exam.id,
        organizationId: snapshot.exam.organizationId,
        title: snapshot.exam.title,
        status: snapshot.exam.status,
        type: snapshot.exam.type,
        code: snapshot.exam.code,
        windowStartsAt: snapshot.exam.windowStartsAt?.toISOString() ?? null,
        windowEndsAt: snapshot.exam.windowEndsAt?.toISOString() ?? null,
      },
      visibility: snapshot.exam.resultsVisibility,
      published,
      publishedAt: publishedAt(snapshot)?.toISOString() ?? null,
      canPublish: !published && blockers(snapshot.checks).length === 0,
      checks: snapshot.checks,
      scoreDistribution: scoreBands(published ? snapshot.existing : snapshot.results),
      notification: notificationFor(snapshot.exam, teacherName, published ? snapshot.existing.length : snapshot.results.length),
    }
  }

  /**
   * POST /exams/{examId}/results/publish. One transaction: the exam status (through Exams), one AttemptResult
   * per submitted attempt, the audit entry and the notifications. The socket push happens after the commit (N3).
   * Publishing again returns the first publication and changes nothing.
   */
  async publish(exam: ExamAccessInfo, actorId: string): Promise<PublishResultsResponse> {
    const teacherName = await this.teacherName(exam.ownerId)
    let sendNotifications: () => void = () => {}
    const response = await this.prisma.$transaction(async (tx) => {
      // Lock the exam row through Exams so two clicks, or a status change by Exams, wait for each other.
      // Then read everything again inside the lock.
      await this.exams.lockForAttempt(tx, exam.id)
      const snapshot = await this.loadSnapshot(exam.id, tx)

      if (isPublished(snapshot)) {
        return {
          publishedAt: (publishedAt(snapshot) ?? new Date()).toISOString(),
          resultCount: snapshot.existing.length,
          notifiedCount: 0,
          alreadyPublished: true,
        }
      }
      const failing = blockers(snapshot.checks)
      if (failing.length > 0) {
        throw new AppError(
          HttpStatus.CONFLICT,
          'CONFLICT',
          `Results cannot be published yet: ${failing.map((check) => check.label).join('; ')}.`,
        )
      }

      await this.examStatus.markResultsPublished(tx, exam.id)

      const now = new Date()
      await tx.attemptResult.createMany({
        data: snapshot.results.map((result) => ({ ...result, examId: exam.id, publishedAt: now })),
      })
      await this.audit.record(tx, {
        action: 'grading.results_published',
        actorId,
        targetType: 'exam',
        targetId: exam.id,
        organizationId: exam.organizationId,
        details: {
          resultCount: snapshot.results.length,
          cancelledCount: snapshot.results.filter((result) => result.cancelled).length,
          visibility: snapshot.exam.resultsVisibility,
        },
      })
      const preview = notificationFor(snapshot.exam, teacherName, snapshot.results.length)
      sendNotifications = await this.notifications.notify(tx, {
        userIds: snapshot.results.map((result) => result.studentId),
        category: 'result',
        type: 'results.published',
        title: preview.title,
        body: preview.body,
        payload: { examId: exam.id },
        targetUrl: preview.targetUrl,
      })
      return {
        publishedAt: now.toISOString(),
        resultCount: snapshot.results.length,
        notifiedCount: new Set(snapshot.results.map((result) => result.studentId)).size,
        alreadyPublished: false,
      }
    })
    sendNotifications()
    return response
  }

  private async loadSnapshot(examId: string, tx?: Prisma.TransactionClient): Promise<Snapshot> {
    const db = tx ?? this.prisma
    // TODO(Member 2, C7): ExamsService.getSummary has no ownerId, resultsVisibility or resultsPublishedAt.
    // When a method gives them (e.g. getResultsInfo(examId, tx)), use it; until then this read stays here.
    const exam = await db.exam.findUnique({
      where: { id: examId },
      select: {
        id: true,
        organizationId: true,
        ownerId: true,
        title: true,
        status: true,
        type: true,
        code: true,
        windowStartsAt: true,
        windowEndsAt: true,
        resultsVisibility: true,
        resultsPublishedAt: true,
      },
    })
    if (!exam) throw notFound('Exam not found.')

    const questions = await this.data.examQuestions(examId, tx)
    const [attempts, answers, grades, integrity, openPairCount, existing] = await Promise.all([
      // TODO(Member 2, C7): no ExamSessionsService method gives each submitted attempt with the questions it
      // received (e.g. listSubmittedAttempts(examId, tx) → { id, studentId, questionIds }); until then this read stays.
      db.attempt.findMany({
        where: { examId, submittedAt: { not: null } },
        orderBy: { id: 'asc' },
        select: { id: true, studentId: true, attemptQuestions: { select: { examQuestion: { select: { questionId: true } } } } },
      }),
      this.sessions.listAnswers(examId, questions.map((row) => row.questionId), tx),
      db.answerGrade.findMany({
        where: { examId },
        select: { answerId: true, attemptId: true, questionId: true, finalScore: true, confirmedAt: true },
      }),
      this.loadIntegrity(examId, tx),
      db.similarityPair.count({ where: { examId, status: 'open' } }),
      db.attemptResult.findMany({
        where: { examId },
        select: { totalScore: true, maxScore: true, finalScore: true, cancelled: true, publishedAt: true },
      }),
    ])

    const points = new Map(questions.map((row) => [row.questionId, row.question.points]))
    const shortIds = new Set(questions.filter((row) => row.question.type === 'short').map((row) => row.questionId))
    const gradedAnswerIds = new Set(grades.map((grade) => grade.answerId))
    const examAnswers = answers.filter((answer) => points.has(answer.questionId))
    const missingGrades = examAnswers.filter((answer) => !gradedAnswerIds.has(answer.id)).length
    const shortGrades = grades.filter((grade) => shortIds.has(grade.questionId))
    const confirmedShort = shortGrades.filter((grade) => grade.confirmedAt !== null).length
    const shortAnswerCount = examAnswers.filter((answer) => shortIds.has(answer.questionId)).length

    const scoresByAttempt = new Map<string, Map<string, number>>()
    for (const grade of grades) {
      if (!scoresByAttempt.has(grade.attemptId)) scoresByAttempt.set(grade.attemptId, new Map())
      scoresByAttempt.get(grade.attemptId)!.set(grade.questionId, grade.finalScore?.toNumber() ?? 0)
    }
    const allQuestionIds = questions.map((row) => row.questionId)
    const results = attempts.map((attempt) => {
      const given = attempt.attemptQuestions.map((row) => row.examQuestion.questionId)
      return computeAttemptResult({
        attemptId: attempt.id,
        studentId: attempt.studentId,
        questionIds: given.length > 0 ? given : allQuestionIds,
        points,
        finalScores: scoresByAttempt.get(attempt.id) ?? new Map(),
        decision: integrity.decisions.get(attempt.id),
      })
    })

    const base = `/teacher/exams/${examId}`
    const checks: PublicationCheck[] = [
      {
        id: 'exam-in-review',
        // TODO(Member 2, L2): a Closed exam moves to In review through ExamsService.markInReview, which does not
        // exist yet. The teacher can't do anything about it, so the label says so and there is no "Fix" link.
        label: exam.status === 'closed'
          ? 'Exam in review (moving a closed exam to review is not available yet)'
          : 'Exam in review',
        complete: exam.status === 'in_review' || exam.status === 'results_published',
        blocking: true,
        targetUrl: null,
      },
      {
        id: 'has-submissions',
        label: `At least one submission (${attempts.length})`,
        complete: attempts.length > 0,
        blocking: true,
        targetUrl: null,
      },
      {
        id: 'grades-complete',
        label: missingGrades === 0 ? 'Every answer has a score' : `Every answer has a score (${missingGrades} missing)`,
        complete: missingGrades === 0,
        blocking: true,
        targetUrl: `${base}/grading/qcm`,
      },
      {
        id: 'short-answers-confirmed',
        label: shortAnswerCount === 0
          ? 'No short answers to review'
          : `Short answers reviewed (${confirmedShort}/${shortAnswerCount})`,
        complete: confirmedShort === shortAnswerCount,
        blocking: true,
        targetUrl: `${base}/grading/short`,
      },
      {
        id: 'integrity-cases-closed',
        label: integrity.openCaseCount === 0
          ? 'No open integrity case'
          : `Integrity cases decided (${integrity.openCaseCount} still open)`,
        complete: integrity.openCaseCount === 0,
        blocking: true,
        // The exam's grading overview lists its open cases (Integrity panel). There is no teacher integrity index
        // (decision E20); Member 4 adds the per-student report (US-37).
        targetUrl: `${base}/grading`,
      },
      {
        id: 'similar-answers-reviewed',
        label: openPairCount === 0
          ? 'Similar answers reviewed'
          : `Similar answers reviewed (${openPairCount} pair${openPairCount === 1 ? '' : 's'} still open)`,
        complete: openPairCount === 0,
        blocking: false,
        targetUrl: `${base}/grading/similar`,
      },
    ]

    return {
      exam,
      results,
      existing: existing.map((row) => ({
        totalScore: row.totalScore.toNumber(),
        maxScore: row.maxScore.toNumber(),
        finalScore: row.finalScore.toNumber(),
        cancelled: row.cancelled,
        publishedAt: row.publishedAt,
      })),
      checks,
    }
  }

  /** Open cases block publishing; decisions change the score (S4). */
  private async loadIntegrity(
    examId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<{ openCaseCount: number; decisions: Map<string, AttemptDecision> }> {
    const [openCases, decisions] = await Promise.all([
      this.integrity.listOpenCases(examId),
      // TODO(Member 4, C7): no IntegrityService method gives the decisions of an exam (e.g. getDecisions(examId, tx)
      // → { attemptId, decision, penaltyPoints }[]); until then this read of integrity_decisions stays here.
      (tx ?? this.prisma).integrityDecision.findMany({
        where: { examId },
        select: { attemptId: true, decision: true, penaltyPoints: true },
      }),
    ])
    return {
      openCaseCount: openCases.length,
      decisions: new Map(decisions.map((row) => [
        row.attemptId,
        { decision: row.decision, penaltyPoints: row.penaltyPoints?.toNumber() ?? null },
      ])),
    }
  }

  private async teacherName(ownerId: string): Promise<string> {
    const [owner] = await this.users.getSummaries([ownerId])
    return owner?.name ?? 'Your teacher'
  }
}

function isPublished(snapshot: Snapshot): boolean {
  return snapshot.existing.length > 0 || snapshot.exam.status === 'results_published'
}

/** The frozen rows' instant first: it is what students see (US-39); Exams may stamp the exam a moment earlier. */
function publishedAt(snapshot: Snapshot): Date | null {
  return snapshot.existing[0]?.publishedAt ?? snapshot.exam.resultsPublishedAt ?? null
}

function blockers(checks: PublicationCheck[]): PublicationCheck[] {
  return checks.filter((check) => check.blocking && !check.complete)
}

/** The notification every student with a result receives (G11). The link is the US-39 result page. */
function notificationFor(exam: ExamRow, teacherName: string, recipientCount: number): ResultsNotificationPreview {
  const available = exam.resultsVisibility === 'score_and_corrections'
    ? 'Your score and corrections are available.'
    : 'Your score is available.'
  return {
    recipientCount,
    title: `Results published: ${exam.title}`.slice(0, 200),
    body: `${teacherName} published the results for ${exam.title}. ${available}`,
    targetUrl: `/student/results/${exam.id}`,
  }
}
