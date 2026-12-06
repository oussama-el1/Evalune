import { HttpStatus, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common'
import { EventEmitter2 } from '@nestjs/event-emitter'
import type { SubmitAttemptResponse } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { ExamsService } from '../exams/exams.service'
import { InvitationsService } from '../invitations/invitations.service'
import { OrganizationsService } from '../organizations/organizations.service'
import { AttemptConnectionsGateway, type ExamConnectionProof } from './attempt-connections.gateway'
import { AttemptTransitionsService, type AttemptSubmission } from './attempt-transitions.service'

const BATCH_SIZE = 25
const SCAN_INTERVAL_MS = 5_000
const timedStatuses = ['in_progress', 'disconnected', 'locked']
type StudentSubmission = { studentId: string; proof: ExamConnectionProof }

@Injectable()
export class AttemptSubmissionService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(AttemptSubmissionService.name)
  private timer?: ReturnType<typeof setInterval>
  private scanning = false
  private stopped = false
  private cursor: string | null = null

  constructor(
    private readonly prisma: PrismaService,
    private readonly exams: ExamsService,
    private readonly organizations: OrganizationsService,
    private readonly invitations: InvitationsService,
    private readonly connections: AttemptConnectionsGateway,
    private readonly transitions: AttemptTransitionsService,
    private readonly events: EventEmitter2,
  ) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.scan(), SCAN_INTERVAL_MS)
    this.timer.unref()
    void this.scan()
  }

  onModuleDestroy() {
    this.stopped = true
    clearInterval(this.timer)
  }

  async submit(attemptId: string, student: StudentSubmission): Promise<SubmitAttemptResponse> {
    const response = await this.finalize(attemptId, student)
    if (!response) throw conflict()
    return response
  }

  private async finalize(attemptId: string, student?: StudentSubmission) {
    const result = await this.prisma.$transaction(async (tx) => {
      let maySubmitVoluntarily = false
      if (student) {
        const locator = await tx.attempt.findFirst({ where: { id: attemptId, studentId: student.studentId }, select: { examId: true } })
        if (!locator) throw notFound()
        const exam = await this.exams.lockForSession(tx, locator.examId)
        if (!exam || exam.archivedAt !== null) throw notFound()
        maySubmitVoluntarily = exam.status === 'open'
        try {
          await this.organizations.assertActiveForAttempt(tx, exam.organizationId)
          await this.invitations.assertEligibleAndLock(tx, exam.id, student.studentId)
        } catch (error) {
          if (error instanceof AppError && error.getStatus() < 500) throw notFound()
          throw error
        }
      } else {
        await this.transitions.lockParents(tx, attemptId)
      }

      const [locked] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM attempts WHERE id = ${attemptId}::uuid FOR UPDATE
      `
      if (!locked) throw notFound()
      const attempt = await tx.attempt.findUniqueOrThrow({
        where: { id: locked.id },
        select: { examId: true, studentId: true, status: true, startedAt: true, endsAt: true, submittedAt: true, submitReason: true },
      })
      if (student && attempt.studentId !== student.studentId) throw notFound()
      if (attempt.submittedAt && attempt.submitReason
        && (attempt.status === 'submitted' || attempt.status === 'flagged' || attempt.status === 'graded')) {
        if (!student) return null
        const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`
        const response: SubmitAttemptResponse = {
          attemptId: locked.id, examId: attempt.examId, status: attempt.status,
          submittedAt: attempt.submittedAt.toISOString(), submitReason: attempt.submitReason, serverTime: now.toISOString(),
        }
        return { response }
      }

      if (student) this.connections.assertOwnership(locked.id, student.studentId, student.proof)
      if (!attempt.startedAt || !attempt.endsAt || !timedStatuses.includes(attempt.status) || attempt.submittedAt) return null
      // This sample under all four locks decides the reason and supplies the persisted timestamp.
      const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`
      const expired = now >= attempt.endsAt
      if (!expired && (!maySubmitVoluntarily || attempt.status !== 'in_progress')) return null
      const reason = expired ? 'time_up' : 'student'
      const transition = await this.transitions.submit(tx, locked.id, reason, expired ? null : attempt.studentId, now)
      const response: SubmitAttemptResponse = {
        attemptId: locked.id, examId: attempt.examId, status: transition.status,
        submittedAt: now.toISOString(), submitReason: reason, serverTime: now.toISOString(),
      }
      return { response, transition }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted })
    if (result?.transition) this.publish(result.transition, attemptId)
    return result?.response ?? null
  }

  private publish(transition: AttemptSubmission, attemptId: string) {
    try {
      transition.afterCommit((name, event) => { this.events.emit(name, event) })
    } catch {
      this.logger.error(`Could not dispatch committed submission event for Attempt ${attemptId}`)
    }
  }

  private async scan() {
    if (this.scanning || this.stopped) return
    this.scanning = true
    try {
      const cursor = this.cursor
      const rows = await this.prisma.$queryRaw<{ id: string }[]>`
        SELECT id FROM attempts
        WHERE started_at IS NOT NULL AND submitted_at IS NULL AND ends_at <= clock_timestamp()
          AND status IN ('in_progress', 'disconnected', 'locked')
          AND (${cursor}::uuid IS NULL OR id > ${cursor}::uuid)
        ORDER BY id LIMIT ${BATCH_SIZE}
      `
      for (const { id } of rows) {
        if (this.stopped) return
        this.cursor = id
        try {
          await this.finalize(id)
        } catch {
          this.logger.warn(`Timeout finalization failed for Attempt ${id}; will retry on the next scan cycle`)
        }
      }
      if (rows.length < BATCH_SIZE) this.cursor = null
    } catch {
      this.logger.warn('Could not scan overdue Attempts; will retry')
    } finally {
      this.scanning = false
    }
  }
}

function notFound() {
  return new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')
}

function conflict() {
  return new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'This Attempt cannot be submitted in its current state.')
}
