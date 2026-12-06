import { HttpStatus, Injectable } from '@nestjs/common'
import type { SubmitReason } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import { Prisma, type AttemptStatus } from '../../generated/prisma/client'
import { AuditService } from '../access-control/audit.service'
import { ExamsService } from '../exams/exams.service'
import { InvitationsService } from '../invitations/invitations.service'
import { OrganizationsService } from '../organizations/organizations.service'

export interface AttemptSubmittedEvent {
  attemptId: string
  examId: string
  studentId: string
  submittedAt: Date
  reason: SubmitReason
  answers: Array<{
    answerId: string
    questionId: string
    selectedOptionIds: string[]
    text: string | null
  }>
}

export interface AttemptSubmission {
  status: 'submitted' | 'flagged'
  /** Call only after the caller-owned transaction commits, on the shared application event bus. */
  afterCommit: (emit: (name: 'attempt.submitted', event: AttemptSubmittedEvent) => void) => void
}

/**
 * Caller must hold Exam, Organization, Invitation and Attempt locks, in that order.
 * These methods use only the supplied transaction and never create a nested one.
 */
@Injectable()
export class AttemptTransitionsService {
  constructor(
    private readonly exams: ExamsService,
    private readonly organizations: OrganizationsService,
    private readonly invitations: InvitationsService,
    private readonly audit: AuditService,
  ) {}

  /** Lock the stable parent rows before an Attempt mutation in the caller's transaction. */
  async lockParents(tx: Prisma.TransactionClient, attemptId: string): Promise<void> {
    const locator = await tx.attempt.findUnique({ where: { id: attemptId }, select: { examId: true, studentId: true } })
    if (!locator) throw attemptNotFound()
    const organizationId = await this.exams.lockForAttempt(tx, locator.examId)
    if (!organizationId) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')
    await this.organizations.lockForAttempt(tx, organizationId)
    await this.invitations.lockForAttempt(tx, locator.examId, locator.studentId)
  }

  async lock(tx: Prisma.TransactionClient, attemptId: string, reason: string, actorId: string | null): Promise<'locked'> {
    const allowed: AttemptStatus[] = actorId === null ? ['in_progress'] : ['in_progress', 'disconnected']
    const now = await databaseNow(tx)
    const [changed] = await tx.attempt.updateManyAndReturn({
      where: { id: attemptId, status: { in: allowed }, submittedAt: null },
      data: { status: 'locked', lockedAt: now, lockReason: reason },
      select: { examId: true , student : { select : { name : true } } },
    })
    if (!changed) {
      const current = await tx.attempt.findUnique({
        where: { id: attemptId }, select: { status: true, submittedAt: true, lockReason: true , student : { select : { name : true } } },
      })
      if (!current) throw attemptNotFound()
      if (current.status === 'locked' && current.submittedAt === null && current.lockReason === reason) return 'locked'
      throw transitionConflict()
    }
    const organizationId = await this.exams.sessionOrganizationId(tx, changed.examId)
    await this.audit.record(tx, {
      action: 'attempt.locked', actorId, targetType: 'attempt', targetId: attemptId,
      organizationId, details: { reason , targetName : changed?.student?.name ?? null },
    })
    return 'locked'
  }

  async unlock(tx: Prisma.TransactionClient, attemptId: string, actorId: string, status: 'in_progress' | 'disconnected' = 'in_progress') {
    const [changed] = await tx.attempt.updateManyAndReturn({
      where: { id: attemptId, status: 'locked', submittedAt: null },
      data: { status, lockedAt: null, lockReason: null },
      select: { examId: true , student : { select : { name : true } } },
    })
    if (!changed) {
      const current = await tx.attempt.findUnique({
        where: { id: attemptId }, select: { status: true, submittedAt: true },
      })
      if (!current) throw attemptNotFound()
      if (current.status === status && current.submittedAt === null) return status
      throw transitionConflict()
    }
    const organizationId = await this.exams.sessionOrganizationId(tx, changed.examId)
    await this.audit.record(tx, {
      action: 'attempt.unlocked', actorId, targetType: 'attempt', targetId: attemptId, organizationId, details: { targetName : changed?.student?.name ?? null },
    })
    return status
  }

  async submit(
    tx: Prisma.TransactionClient, attemptId: string, reason: SubmitReason, actorId: string | null = null, decisionTime?: Date,
  ): Promise<AttemptSubmission> {
    const status = reason === 'violation_rule' ? 'flagged' : 'submitted'
    const allowed: AttemptStatus[] = reason === 'student' ? ['in_progress']
      : reason === 'violation_rule' ? ['in_progress', 'locked'] : ['in_progress', 'disconnected', 'locked']
    const submittedAt = decisionTime ?? await databaseNow(tx)
    const [changed] = await tx.attempt.updateManyAndReturn({
      where: { id: attemptId, status: { in: allowed }, submittedAt: null },
      data: { status, submittedAt, submitReason: reason },
      select: { examId: true, studentId: true , student : { select : { name : true } } },
    })
    if (!changed) {
      const current = await tx.attempt.findUnique({
        where: { id: attemptId }, select: { status: true, submittedAt: true, submitReason: true },
      })
      if (!current) throw attemptNotFound()
      if (current.status === status && current.submittedAt !== null && current.submitReason === reason) {
        return { status, afterCommit: () => undefined }
      }
      throw transitionConflict()
    }
    const rows = await tx.answer.findMany({
      where: { attemptId }, orderBy: [{ questionId: 'asc' }, { id: 'asc' }],
      select: { id: true, questionId: true, selectedOptionIds: true, text: true },
    })
    const event: AttemptSubmittedEvent = {
      attemptId, examId: changed.examId, studentId: changed.studentId, submittedAt, reason,
      answers: rows.map((row) => ({ answerId: row.id, questionId: row.questionId,
        selectedOptionIds: row.selectedOptionIds, text: row.text })),
    }
    const organizationId = await this.exams.sessionOrganizationId(tx, changed.examId)
    await this.audit.record(tx, {
      action: 'attempt.submitted', actorId: reason === 'student' ? changed.studentId : actorId,
      targetType: 'attempt', targetId: attemptId, organizationId, details: { reason , targetName : changed?.student?.name ?? null},
    })
    return { status, afterCommit: (emit) => emit('attempt.submitted', event) }
  }
}

async function databaseNow(tx: Prisma.TransactionClient): Promise<Date> {
  const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`
  return now
}

function attemptNotFound(): AppError {
  return new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')
}

function transitionConflict(): AppError {
  return new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Attempt cannot change in its current state.')
}
