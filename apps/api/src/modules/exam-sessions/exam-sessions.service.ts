// Owner: Member 2
import { HttpStatus, Injectable } from '@nestjs/common'
import { EventEmitter2 } from '@nestjs/event-emitter'
import { AppError } from '../../common/errors/app-error'
import { ATTEMPT_SUBMITTED, type AttemptSubmitted } from '../../common/events'
import type { AttemptStatus, Prisma, SubmitReason } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { AuditService } from '../access-control/audit.service'

@Injectable()
export class ExamSessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly events: EventEmitter2,
  ) {}

  async lock(tx: Prisma.TransactionClient, attemptId: string, reason: string, actor: string | null): Promise<'locked'> {
    const allowedStatuses: AttemptStatus[] = actor === null ? ['in_progress'] : ['in_progress', 'disconnected']
    const [attempt] = await tx.attempt.updateManyAndReturn({
      where: { id: attemptId, status: { in: allowedStatuses }, submittedAt: null },
      data: { status: 'locked', lockedAt: new Date(), lockReason: reason },
      select: { examId: true },
    })

    if (!attempt) return this.rejectTransition(tx, attemptId, 'Attempt cannot be locked in its current state.')

    const exam = await tx.exam.findUniqueOrThrow({
      where: { id: attempt.examId },
      select: { organizationId: true },
    })
    await this.audit.record(tx, {
      action: 'attempt.locked',
      actorId: actor,
      targetType: 'attempt',
      targetId: attemptId,
      organizationId: exam.organizationId,
      details: { reason },
    })
    return 'locked'
  }

  async submit(
    tx: Prisma.TransactionClient,
    attemptId: string,
    reason: SubmitReason,
  ): Promise<{ status: 'submitted' | 'flagged'; afterCommit: () => void }> {
    const status = reason === 'violation_rule' ? 'flagged' : 'submitted'
    const allowedStatuses: AttemptStatus[] = ['in_progress']
    if (reason !== 'student') allowedStatuses.push('locked')
    if (reason !== 'student' && reason !== 'violation_rule') allowedStatuses.push('disconnected')

    const submittedAt = new Date()
    const [attempt] = await tx.attempt.updateManyAndReturn({
      where: { id: attemptId, status: { in: allowedStatuses }, submittedAt: null },
      data: { status, submittedAt, submitReason: reason },
      select: { examId: true, studentId: true },
    })

    if (!attempt) return this.rejectTransition(tx, attemptId, 'Attempt cannot be submitted in its current state.')

    const answers = await tx.answer.findMany({
      where: { attemptId },
      select: { id: true, questionId: true, selectedOptionIds: true, text: true },
    })
    const event: AttemptSubmitted = {
      attemptId,
      examId: attempt.examId,
      studentId: attempt.studentId,
      submittedAt,
      reason,
      answers: answers.map(({ id, questionId, selectedOptionIds, text }) => ({
        answerId: id,
        questionId,
        selectedOptionIds,
        text,
      })),
    }

    return {
      status,
      afterCommit: () => {
        this.events.emit(ATTEMPT_SUBMITTED, event)
      },
    }
  }

  private async rejectTransition(tx: Prisma.TransactionClient, attemptId: string, message: string): Promise<never> {
    const attempt = await tx.attempt.findUnique({ where: { id: attemptId }, select: { id: true } })
    if (!attempt) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')
    throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', message)
  }

  /** Submitted attempts per exam (a graded attempt keeps its submit time); an exam without any is missing */
  async countSubmitted(examIds: readonly string[], tx?: Prisma.TransactionClient): Promise<Map<string, number>> {
    if (examIds.length === 0) return new Map()

    const rows = await (tx ?? this.prisma).attempt.groupBy({
      by: ['examId'],
      where: { examId: { in: [...examIds] }, submittedAt: { not: null } },
      _count: { _all: true },
    })
    return new Map(rows.map((row) => [row.examId, row._count._all]))
  }
}
