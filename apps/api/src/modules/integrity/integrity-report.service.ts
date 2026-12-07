import { HttpStatus, Injectable } from '@nestjs/common'
import type {
  IntegrityDecisionUnavailableReason, RecordedIntegrityDecision, RecordIntegrityDecisionRequest, TeacherIntegrityCase,
  TeacherIntegrityRelatedAttempt, TeacherIntegrityReport,
} from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { AuditService } from '../access-control/audit.service'
import { ExamsService } from '../exams/exams.service'
import { NotificationsService } from '../notifications/notifications.service'
import { OrganizationsService } from '../organizations/organizations.service'
import { TEACHER_NOTIFICATION_MESSAGES, WARNING_MESSAGES } from './utils/integrity-event-rules'
import { ModuleRef } from '@nestjs/core'
import { GradingService } from '../grading/grading.service'
import { ExamSessionsService } from '../exam-sessions/exam-sessions.service'
import { UsersService } from '../users/users.service'
import { LocationGateReadService } from '../location/location-gate-read.service'

const caseSelect = { id: true, source: true, status: true, escalatedToAdminAt: true } satisfies Prisma.IntegrityCaseSelect

function caseResponse(row: Prisma.IntegrityCaseGetPayload<{ select: typeof caseSelect }>): TeacherIntegrityCase {
  return { ...row, escalatedToAdminAt: row.escalatedToAdminAt?.toISOString() ?? null }
}

type ReportContext = { submittedAt: Date | null; exam: { status: string } }
type DecisionRow = { decision: RecordIntegrityDecisionRequest['decision']; penaltyPoints: Prisma.Decimal | null; comment: string | null }

function lifecycleBlock(attempt: ReportContext): IntegrityDecisionUnavailableReason | null {
  if (attempt.exam.status === 'results_published') return 'results_published'
  if (attempt.exam.status !== 'closed' && attempt.exam.status !== 'in_review') return 'exam_not_in_review'
  if (attempt.submittedAt === null) return 'attempt_not_submitted'
  return null
}

export function decisionResponse(decision: DecisionRow): RecordedIntegrityDecision {
  return { decision: decision.decision, comment: decision.comment ?? '', penaltyPoints: decision.penaltyPoints?.toNumber() ?? null }
}

@Injectable()
export class IntegrityReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exams: ExamsService,
    private readonly organizations: OrganizationsService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly users: UsersService,
    private readonly locations: LocationGateReadService,
    private readonly modules: ModuleRef
) {}

  private async context(tx: Prisma.TransactionClient, attemptId: string, teacherId: string)
  {
    const sessions = this.modules.get(ExamSessionsService, { strict: false })
    const attempt = await sessions.readIntegrityAttempt(tx, attemptId)
    const exam = attempt && (await this.exams.readIntegrityExamHeaders(tx, teacherId, [attempt.examId]))[0]
    if (!attempt || !exam) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')
    return { ...attempt, exam }
  }

  async read(attemptId: string, teacherId: string): Promise<TeacherIntegrityReport>
  {
    return this.prisma.$transaction(async (tx) => {

      const attempt = await this.context(tx, attemptId, teacherId)
      const examId = attempt.exam.id
      const cases = await tx.integrityCase.findMany({
        where: { attemptId, examId },
        select: caseSelect,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      })
      const events = await tx.integrityEvent.findMany({
        where: { attemptId, examId },
        select: { id: true, type: true, severity: true, occurredAt: true, durationMs: true, countsAsViolation: true },
      })
      const checks = await this.locations.readIntegrityEvidence(tx, examId, attemptId)
      const grading = this.modules.get(GradingService, { strict: false })
      const [matches, score, decision, policy, organization, students] = await Promise.all([
        grading.listSimilarityEvidenceForAttempt(tx, examId, attemptId),
        grading.readIntegrityScore(tx, examId, attemptId),
        tx.integrityDecision.findUnique({ where: { attemptId }, select: { decision: true, penaltyPoints: true, comment: true } }),
        tx.integrityPolicy.findUnique({ where: { examId }, select: { examId: true, securityLevel: true, violationRule: true, violationThreshold: true } }),
        this.organizations.requireExisting(attempt.exam.organizationId, tx),
        this.users.getSummaries([attempt.studentId], tx),
      ])
      const relatedAttempts = await this.relatedAttempts(tx, examId, attemptId, matches)
      const timeline: TeacherIntegrityReport['timeline'] = [
        ...events.map((event) => ({
          id: event.id,
          occurredAt: event.occurredAt.toISOString(),
          type: event.type,
          severity: event.severity,
          durationMs: event.durationMs,
          countsAsViolation: event.countsAsViolation,
          detail: TEACHER_NOTIFICATION_MESSAGES[event.type] ?? WARNING_MESSAGES[event.type]
            ?? (event.countsAsViolation ? 'Counted violation' : 'Recorded exam event'),
        })),
        ...checks.map((check) => ({
          id: check.id,
          occurredAt: check.checkedAt.toISOString(),
          type: 'LOCATION_CHECK',
          severity: null,
          passed : check.passed,
          durationMs: null,
          detail: [check.kind, check.method.replaceAll('_', ' '), check.passed ? 'Passed' : 'Failed',
            check.distanceM === null ? null : `${check.distanceM} m`, check.passed ? null : check.failureReason].filter(Boolean).join(' · '),
        })),
        ...matches.map((match) => ({
          id: match.id, occurredAt: match.createdAt.toISOString(), type: 'SIMILAR_ANSWERS',
          severity: null, durationMs: null, detail: `${Math.round(match.score.toNumber() * 100)}% match · ${match.status}`,
        })),
      ]
      timeline.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.id.localeCompare(b.id))
      const { windowStartsAt, windowEndsAt, ...header } = attempt.exam
      const decisionUnavailableReason = decision ? 'decision_already_recorded'
        : organization.status === 'suspended' ? 'organization_suspended' : lifecycleBlock(attempt)
      return {
        exam: { ...header, windowStartsAt: windowStartsAt?.toISOString() ?? null, windowEndsAt: windowEndsAt?.toISOString() ?? null },
        student: { id: attempt.studentId, name: students[0]?.name ?? 'Unknown student' }, status: attempt.status,
        violationCount: events.filter((event) => event.countsAsViolation).length,
        timeline, score, cases: cases.map(caseResponse), relatedAttempts,
        policy: policy ?? { examId, securityLevel: 'standard', violationRule: 'warn_only', violationThreshold: null },
        decision: decision ? decisionResponse(decision) : null,
        canRecordDecision: decisionUnavailableReason === null,
        decisionUnavailableReason,
      }
    }, { isolationLevel: 'RepeatableRead' })
  }

  /**
   * Attempts that share an escalated similarity pair with this one. Escalating a pair opens a case for both of its
   * attempts in one transaction, so the other attempt is found through the cases of the same pair.
   */
  private async relatedAttempts(
    tx: Prisma.TransactionClient, examId: string, attemptId: string, pairs: { id: string; status: string }[],
  ): Promise<TeacherIntegrityRelatedAttempt[]> {
    const pairIds = pairs.filter((pair) => pair.status === 'escalated').map((pair) => pair.id)
    if (pairIds.length === 0) return []
    const cases = await tx.integrityCase.findMany({
      where: { examId, similarityPairId: { in: pairIds }, attemptId: { not: attemptId } },
      select: { attemptId: true },
    })
    const attemptIds = [...new Set(cases.map((row) => row.attemptId))]
    if (attemptIds.length === 0) return []

    const sessions = this.modules.get(ExamSessionsService, { strict: false })
    const [attempts, decisions] = await Promise.all([
      sessions.listIntegrityAttempts(tx, examId, attemptIds),
      tx.integrityDecision.findMany({ where: { examId, attemptId: { in: attemptIds } }, select: { attemptId: true } }),
    ])
    const students = await this.users.getSummaries([...new Set(attempts.map((row) => row.studentId))], tx)
    const names = new Map(students.map((student) => [student.id, student.name]))
    const decided = new Set(decisions.map((row) => row.attemptId))
    return attempts
      .map((row) => ({ attemptId: row.id, studentName: names.get(row.studentId) ?? 'Unknown student', hasDecision: decided.has(row.id) }))
      .sort(byReviewOrder)
  }

  async escalate(attemptId: string, caseId: string, teacherId: string): Promise<TeacherIntegrityCase> {
    return this.prisma.$transaction(async (tx) => {
      const attempt = await this.context(tx, attemptId, teacherId)
      const exam = await this.exams.lockForSession(tx, attempt.exam.id)
      if (!exam || exam.archivedAt !== null || exam.ownerId !== teacherId) {
        throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Integrity case not found.')
      }
      await this.organizations.assertPublicationAccess(tx, exam.organizationId, teacherId)
      const where = { id: caseId, attemptId, examId: exam.id }
      const [updated] = await tx.integrityCase.updateManyAndReturn({
        where: { ...where, escalatedToAdminAt: null },
        data: { escalatedToAdminAt: new Date() },
        select: caseSelect,
      })
      if (updated) {
        await this.audit.record(tx, {
          actorId: teacherId, action: 'integrity.case_escalated', targetType: 'integrity_case',
          targetId: caseId, organizationId: exam.organizationId, details: { attemptId, examId: exam.id },
        })
        return caseResponse(updated)
      }
      const existing = await tx.integrityCase.findFirst({ where, select: caseSelect })
      if (!existing) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Integrity case not found.')
      return caseResponse(existing)
    })
  }

  async record(attemptId: string, teacherId: string, input: RecordIntegrityDecisionRequest): Promise<RecordedIntegrityDecision> {
    const comment = input.comment?.trim() ?? ''
    const penaltyPoints = input.penaltyPoints ?? null
    if ((input.decision !== 'accept' && !comment) || (input.decision === 'penalty') !== (penaltyPoints !== null)) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'A reason is required for penalties and cancellation. Supply points only for a penalty.')
    }

    const { decision, send } = await this.prisma.$transaction(async (tx) => {
      const original = await this.context(tx, attemptId, teacherId)
      const exam = await this.exams.lockForSession(tx, original.exam.id)
      if (!exam || exam.ownerId !== teacherId) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')
      await this.organizations.assertPublicationAccess(tx, exam.organizationId, teacherId)
      const sessions = this.modules.get(ExamSessionsService, { strict: false })
      if (!await sessions.lockAttemptForIntegrityDecision(tx, exam.id, attemptId)) {
        throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')
      }
      const attempt = await this.context(tx, attemptId, teacherId)
      const existing = await tx.integrityDecision.findUnique({
        where: { attemptId }, select: { decision: true, penaltyPoints: true, comment: true },
      })
      if (existing) {
        const recorded = decisionResponse(existing)
        if (recorded.decision === input.decision && recorded.comment === comment && recorded.penaltyPoints === penaltyPoints) {
          return { decision: recorded, send: null }
        }
        throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'A decision has already been recorded.')
      }
      if (lifecycleBlock(attempt)) throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Decisions require a submitted attempt in a closed exam or an exam in review.')

      const recorded = await tx.integrityDecision.create({
        data: { attemptId, examId: exam.id, decision: input.decision, penaltyPoints, comment, decidedById: teacherId },
        select: { decision: true, penaltyPoints: true, comment: true },
      })
      await tx.integrityCase.updateMany({
        where: { examId: exam.id, attemptId, status: 'open' },
        data: { status: 'resolved', resolvedAt: new Date() },
      })
      await this.audit.record(tx, {
        action: 'integrity.decision_recorded', actorId: teacherId, targetType: 'attempt', targetId: attemptId,
        organizationId: exam.organizationId, details: { decision: input.decision, penaltyPoints },
      })
      const send = await this.notifications.notify(tx, {
        userIds: [attempt.studentId],
        category: 'update',
        type: 'exam.review_updated',
        title: 'Exam review updated',
        body: 'Your teacher updated an exam review. The outcome will be available when results are published.',
      })
      return { decision: decisionResponse(recorded), send }
    })
    send?.()
    return decision
  }

}

/** Awaiting a decision first, then by name, then by attempt id. */
function byReviewOrder(a: TeacherIntegrityRelatedAttempt, b: TeacherIntegrityRelatedAttempt): number {
  return Number(a.hasDecision) - Number(b.hasDecision)
    || a.studentName.localeCompare(b.studentName)
    || a.attemptId.localeCompare(b.attemptId)
}
