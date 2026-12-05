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
import type { ExamAccessInfo } from '../exams/exams.service'
import { NotificationsService } from '../notifications/notifications.service'
import { UsersService } from '../users/users.service'
import { loadExamQuestions, notFound, STUDENT_INVITATION_STATUSES, type Db } from './grading-data'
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
    private readonly users: UsersService,
    private readonly notifications: NotificationsService,
    @Inject(RESULTS_EXAM_STATUS) private readonly examStatus: ResultsExamStatus,
  ) {}

  /** GET /results/exams: the teacher's own exams that are closed, in review or published. */
  async listExams(teacherId: string): Promise<ResultsExamSummary[]> {
    // TODO(Member 2, C7): read through an ExamsService list method when one exists (same as GradingService.listExams).
    const exams = await this.prisma.exam.findMany({
      where: {
        ownerId: teacherId,
        archivedAt: null,
        status: { in: [...RESULTS_LIST_STATUSES] },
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
        resultsPublishedAt: true,
        _count: {
          select: {
            invitations: { where: { status: { in: [...STUDENT_INVITATION_STATUSES] } } },
            attempts: { where: { submittedAt: { not: null } } },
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
      submittedCount: exam._count.attempts,
      studentCount: exam._count.invitations,
      publishedAt: exam.resultsPublishedAt?.toISOString() ?? null,
    }))
  }

  /** GET /exams/{examId}/results/publication: checklist, blockers, score bands and notification preview. */
  async getPublication(examId: string): Promise<ResultsPublicationResponse> {
    const snapshot = await this.loadSnapshot(this.prisma, examId)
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
      // Lock the exam row (read only, as other modules do) so two clicks, or a status change by Exams,
      // wait for each other. Then read everything again inside the lock.
      await tx.$queryRaw`SELECT id FROM exams WHERE id = ${exam.id}::uuid FOR UPDATE`
      const snapshot = await this.loadSnapshot(tx, exam.id)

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

  private async loadSnapshot(db: Db, examId: string): Promise<Snapshot> {
    // TODO(Member 2, C7): exam, attempts and answers are Member 2's tables; Grading only reads them here,
    // as GradingService already does, until ExamsService / ExamSessionsService offer read methods.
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

    const [questions, attempts, answers, grades, integrity, openPairCount, existing] = await Promise.all([
      loadExamQuestions(db, examId),
      db.attempt.findMany({
        where: { examId, submittedAt: { not: null } },
        orderBy: { id: 'asc' },
        select: { id: true, studentId: true, attemptQuestions: { select: { examQuestion: { select: { questionId: true } } } } },
      }),
      db.answer.findMany({
        where: { attempt: { examId, submittedAt: { not: null } } },
        select: { id: true, attemptId: true, questionId: true },
      }),
      db.answerGrade.findMany({
        where: { examId },
        select: { answerId: true, attemptId: true, questionId: true, finalScore: true, confirmedAt: true },
      }),
      loadIntegrity(db, examId),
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
        label: `Short answers reviewed (${confirmedShort}/${shortAnswerCount})`,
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
        targetUrl: '/teacher/integrity',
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

  private async teacherName(ownerId: string): Promise<string> {
    const [owner] = await this.users.getSummaries([ownerId])
    return owner?.name ?? 'Your teacher'
  }
}

/**
 * TODO(Member 4, C7): integrity_cases and integrity_decisions are Member 4's tables; Grading only reads them.
 * When IntegrityService.getDecisions(examId) and hasOpenCases(examId) exist (docs/architecture.md), replace the
 * body with:
 *   const [decisions, open] = await Promise.all([this.integrity.getDecisions(examId), this.integrity.hasOpenCases(examId)])
 *   return { openCaseCount: open ? 1 : 0, decisions: new Map(decisions.map((d) => [d.attemptId, d])) }
 * (move it into the service, inject IntegrityService and import IntegrityModule in grading.module.ts).
 */
async function loadIntegrity(db: Db, examId: string): Promise<{ openCaseCount: number; decisions: Map<string, AttemptDecision> }> {
  const [openCaseCount, decisions] = await Promise.all([
    db.integrityCase.count({ where: { examId, status: 'open' } }),
    db.integrityDecision.findMany({ where: { examId }, select: { attemptId: true, decision: true, penaltyPoints: true } }),
  ])
  return {
    openCaseCount,
    decisions: new Map(decisions.map((row) => [
      row.attemptId,
      { decision: row.decision, penaltyPoints: row.penaltyPoints?.toNumber() ?? null },
    ])),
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
