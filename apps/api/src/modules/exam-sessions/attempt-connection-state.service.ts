import { HttpStatus, Injectable, Logger } from '@nestjs/common'
import { EventEmitter2 } from '@nestjs/event-emitter'
import type { AttemptStatus } from '@evalune/contracts'
import { PrismaService } from '../../prisma/prisma.service'
import { AppError } from '../../common/errors/app-error'
import { INTEGRITY_ALERT } from '../../common/events'
import { ExamsService } from '../exams/exams.service'
import { OrganizationsService } from '../organizations/organizations.service'
import { InvitationsService } from '../invitations/invitations.service'
import { IntegrityService } from '../integrity/integrity.service'

@Injectable()
export class AttemptConnectionStateService {
  private readonly logger = new Logger(AttemptConnectionStateService.name)
  constructor(
    private readonly prisma: PrismaService,
    private readonly exams: ExamsService,
    private readonly organizations: OrganizationsService,
    private readonly invitations: InvitationsService,
    private readonly integrity: IntegrityService,
    private readonly events: EventEmitter2,
  ) {}

  async observe(attemptId: string, studentId: string, event: 'join' | 'DISCONNECTED' | 'SECOND_SESSION') {
    const result = await this.prisma.$transaction(async (tx) => {
      const locator = await tx.attempt.findFirst({ where: { id: attemptId, studentId }, select: { examId: true } })
      if (!locator) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')
      const exam = await this.exams.lockForSession(tx, locator.examId)
      if (!exam || exam.archivedAt !== null) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')
      await this.organizations.assertActiveForAttempt(tx, exam.organizationId)
      await this.invitations.assertEligibleAndLock(tx, exam.id, studentId)
      const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM attempts WHERE id = ${attemptId}::uuid AND student_id = ${studentId}::uuid FOR UPDATE`
      if (!locked.length) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')
      const attempt = await tx.attempt.findUniqueOrThrow({ where: { id: attemptId }, select: { status: true, endsAt: true, submittedAt: true } })
      const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`
      const writable = attempt.submittedAt === null && attempt.endsAt !== null && now < attempt.endsAt
      let status: AttemptStatus = attempt.status
      let type: 'DISCONNECTED' | 'RECONNECTED' | 'SECOND_SESSION' | null = null
      if (writable && event === 'join' && status === 'disconnected') {
        status = 'in_progress'
        type = 'RECONNECTED'
      } else if (writable && event === 'DISCONNECTED' && status === 'in_progress') {
        status = 'disconnected'
        type = 'DISCONNECTED'
      } else if (writable && event === 'SECOND_SESSION' && ['in_progress', 'disconnected', 'locked'].includes(status)) {
        type = 'SECOND_SESSION'
      }
      if (status !== attempt.status) await tx.attempt.update({ where: { id: attemptId }, data: { status } })
      const recorded = type ? await this.integrity.recordServerEvent(tx, attemptId, type) : null
      const violationCount = recorded ? await this.integrity.countViolations(tx, attemptId) : 0
      return { status, now, recorded, violationCount, endsAt: attempt.endsAt }
    }, { isolationLevel: 'ReadCommitted' })
    // Integrity's notification outbox callback and the shared alert are post-commit effects.
    if (result.recorded) {
      const event = result.recorded.record
      try {
        result.recorded.send?.()
      } catch {
        this.logger.error(`Integrity notification delivery failed for Attempt ${attemptId} (${event.type})`)
      }
      try {
        this.events.emit(INTEGRITY_ALERT, { attemptId, examId: event.examId, type: event.type,
          severity: event.severity, occurredAt: event.occurredAt, violationCount: result.violationCount })
      } catch {
        this.logger.error(`Integrity alert delivery failed for Attempt ${attemptId} (${event.type})`)
      }
    }
    return { status: result.status, serverTime: result.now.toISOString(),
      ...(result.endsAt ? { endsAt: result.endsAt.toISOString() } : {}) }
  }
}
