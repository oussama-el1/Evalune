import { HttpStatus, Injectable } from '@nestjs/common'
import type { IntegrityDecisionUnavailableReason, RecordedIntegrityDecision, RecordIntegrityDecisionRequest, TeacherIntegrityCase, TeacherIntegrityReport } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { AuditService } from '../access-control/audit.service'
import { ExamsService, ownedIntegrityExamWhere } from '../exams/exams.service'
import { NotificationsService } from '../notifications/notifications.service'
import { OrganizationsService } from '../organizations/organizations.service'
import { TEACHER_NOTIFICATION_MESSAGES, WARNING_MESSAGES } from './utils/integrity-event-rules'
import { ModuleRef } from '@nestjs/core'
import { GradingService } from '../grading/grading.service'

const reportContext = {
  id: true,
  status: true,
  submittedAt: true,
  student: { select: { id: true, name: true } },
  exam: { select: {
    id: true, title: true, status: true, type: true, code: true, organizationId: true,
    windowStartsAt: true, windowEndsAt: true,
    organization: { select: { status: true } },
    integrityPolicy: { select: { examId: true, securityLevel: true, violationRule: true, violationThreshold: true } },
  } },
  integrityDecision: { select: { decision: true, penaltyPoints: true, comment: true } },
} satisfies Prisma.AttemptSelect

const caseSelect = { id: true, source: true, status: true, escalatedToAdminAt: true } satisfies Prisma.IntegrityCaseSelect

function caseResponse(row: Prisma.IntegrityCaseGetPayload<{ select: typeof caseSelect }>): TeacherIntegrityCase {
  return { ...row, escalatedToAdminAt: row.escalatedToAdminAt?.toISOString() ?? null }
}

type ReportContext = Prisma.AttemptGetPayload<{ select: typeof reportContext }>

function lifecycleBlock(attempt: ReportContext): IntegrityDecisionUnavailableReason | null {
  if (attempt.exam.status === 'results_published') return 'results_published'
  if (attempt.exam.status !== 'closed' && attempt.exam.status !== 'in_review') return 'exam_not_in_review'
  if (attempt.submittedAt === null) return 'attempt_not_submitted'
  return null
}

export function decisionResponse(decision: NonNullable<ReportContext['integrityDecision']>): RecordedIntegrityDecision {
  return { decision: decision.decision, comment: decision.comment, penaltyPoints: decision.penaltyPoints?.toNumber() ?? null }
}

@Injectable()
export class IntegrityReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exams: ExamsService,
    private readonly organizations: OrganizationsService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly modules: ModuleRef
) {}

  private async context(tx: Prisma.TransactionClient, attemptId: string, teacherId: string)
  {
    const attempt = await tx.attempt.findFirst({
      where: { id: attemptId, exam: ownedIntegrityExamWhere(teacherId) },
      select: reportContext,
    })
    if (!attempt) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')
    return attempt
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
      const checks = await tx.locationCheck.findMany({
        where: { attemptId, examId },
        select: { id: true, method: true, kind: true, passed: true, checkedAt: true, distanceM: true, failureReason: true },
      })
      const grading = this.modules.get(GradingService, { strict: false })
      const matches = await grading.listSimilarityEvidenceForAttempt(tx, examId, attemptId)
      const score = await this.score(tx, attempt)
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
      const { organization, integrityPolicy, windowStartsAt, windowEndsAt, ...header } = attempt.exam
      const decisionUnavailableReason = attempt.integrityDecision ? 'decision_already_recorded'
        : organization.status === 'suspended' ? 'organization_suspended' : lifecycleBlock(attempt)
      return {
        exam: { ...header, windowStartsAt: windowStartsAt?.toISOString() ?? null, windowEndsAt: windowEndsAt?.toISOString() ?? null },
        student: attempt.student, status: attempt.status,
        violationCount: events.filter((event) => event.countsAsViolation).length,
        timeline, score, cases: cases.map(caseResponse),
        policy: integrityPolicy ?? { examId, securityLevel: 'standard', violationRule: 'warn_only', violationThreshold: null },
        decision: attempt.integrityDecision ? decisionResponse(attempt.integrityDecision) : null,
        canRecordDecision: decisionUnavailableReason === null,
        decisionUnavailableReason,
      }
    }, { isolationLevel: 'RepeatableRead' })
  }

  async escalate(attemptId: string, caseId: string, teacherId: string): Promise<TeacherIntegrityCase> {
    return this.prisma.$transaction(async (tx) => {
      const attempt = await this.context(tx, attemptId, teacherId)
      const exam = await this.exams.lockForSession(tx, attempt.exam.id)
      if (!exam || exam.archivedAt !== null || exam.ownerId !== teacherId) {
        throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Integrity case not found.')
      }
      await this.organizations.assertActiveForAttempt(tx, exam.organizationId)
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
      await this.organizations.assertActiveForAttempt(tx, exam.organizationId)
      const [locked] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM attempts WHERE id = ${attemptId}::uuid AND exam_id = ${exam.id}::uuid FOR UPDATE
      `
      if (!locked) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')
      const attempt = await this.context(tx, attemptId, teacherId)
      if (attempt.integrityDecision) {
        const recorded = decisionResponse(attempt.integrityDecision)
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
        where: { attemptId, status: 'open' },
        data: { status: 'resolved', resolvedAt: new Date() },
      })
      await this.audit.record(tx, {
        action: 'integrity.decision_recorded', actorId: teacherId, targetType: 'attempt', targetId: attemptId,
        organizationId: exam.organizationId, details: { decision: input.decision, penaltyPoints },
      })
      const send = await this.notifications.notify(tx, {
        userIds: [attempt.student.id],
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

  private async score(tx: Prisma.TransactionClient, attempt: ReportContext) {
    const published = await tx.attemptResult.findUnique({
      where: { attemptId: attempt.id }, select: { totalScore: true, maxScore: true },
    })
    if (published) return { total: published.totalScore.toNumber(), max: published.maxScore.toNumber() }
    if (!attempt.submittedAt) return null
    const questions = await tx.attemptQuestion.findMany({
      where: { attemptId: attempt.id }, select: { examQuestion: { select: { frozen: true } } },
    })
    const answers = await tx.answer.findMany({
      where: { attemptId: attempt.id }, select: { grade: { select: { finalScore: true, autoScore: true } } },
    })
    const points = questions.map(({ examQuestion: { frozen } }) =>
      frozen && typeof frozen === 'object' && !Array.isArray(frozen) && typeof frozen.points === 'number' ? frozen.points : null)
    const scores = answers.map(({ grade }) => grade?.finalScore ?? grade?.autoScore ?? null)
    if (points.length === 0 || points.some((value) => value === null) || scores.some((value) => value === null)) return null
    return {
      total: scores.reduce<Prisma.Decimal>((sum, value) => sum.plus(value ?? 0), new Prisma.Decimal(0)).toNumber(),
      max: points.reduce<Prisma.Decimal>((sum, value) => sum.plus(value ?? 0), new Prisma.Decimal(0)).toNumber(),
    }
  }
}
