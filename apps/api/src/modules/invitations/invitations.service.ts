// Owner: Member 1
import { Injectable } from '@nestjs/common'
import type { CanStartResult, ExamInvitationStatus, StudentExamAccess } from '@evalune/contracts'
import { Prisma } from '../../generated/prisma/client'
import { AppError } from '../../common/errors/app-error'
import { HttpStatus } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { InvitationDeliveryService } from './invitation-delivery.service'

/** Invitations that can still lead to an attempt; denied and revoked ones cannot. */
const ELIGIBLE_STATUSES: ExamInvitationStatus[] = ['invited', 'opened', 'pending_approval', 'joined']

export interface ExamParticipant {
  userId: string | null
  email: string
  status: ExamInvitationStatus
  startedAt: Date | null
}

export interface StudentInvitation {
  examId: string
  status: StudentExamAccess
}

@Injectable()
export class InvitationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly delivery: InvitationDeliveryService,
  ) {}

  /** Lobby asks this before an attempt exists */
  async canStart(examId: string, userId: string): Promise<CanStartResult> {
    const invitation = await this.prisma.examInvitation.findFirst({
      where: { examId, userId },
      select: { status: true },
    })
    if (!invitation) return { allowed: false, reason: 'not_invited' }

    switch (invitation.status) {
      case 'joined':
        return { allowed: true }
      case 'revoked':
        return { allowed: false, reason: 'revoked' }
      case 'denied':
        return { allowed: false, reason: 'denied' }
      default:
        return { allowed: false, reason: 'not_joined' }
    }
  }

  sendPendingInvitations(examId: string): Promise<void> {
    return this.delivery.sendPending(examId)
  }

  /** Called after the parent Exam lock, before the Attempt lock. Revocation also updates this row. */
  async assertEligibleAndLock(tx: Prisma.TransactionClient, examId: string, studentId: string): Promise<void> {
    const rows = await tx.$queryRaw<{ status: ExamInvitationStatus }[]>`
      SELECT status FROM exam_invitations
      WHERE exam_id = ${examId}::uuid AND user_id = ${studentId}::uuid FOR UPDATE
    `
    if (!rows.some((row) => row.status === 'joined')) {
      throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam invitation not found.')
    }
  }

  /** Lock the student's invitation rows for this Exam in the caller's transaction. */
  async lockForAttempt(tx: Prisma.TransactionClient, examId: string, studentId: string): Promise<void> {
    await tx.$queryRaw`
      SELECT id FROM exam_invitations WHERE exam_id = ${examId}::uuid
        AND user_id = ${studentId}::uuid ORDER BY id FOR UPDATE
    `
  }

  /** Lock the joined recipient rows against pre-start revocation before creating broadcast notifications. */
  async lockJoinedRecipients(tx: Prisma.TransactionClient, examId: string, studentIds: string[]): Promise<Set<string>> {
    if (!studentIds.length) return new Set()
    const ids = Prisma.join(studentIds.map(id => Prisma.sql`${id}::uuid`))
    const rows = await tx.$queryRaw<{ user_id: string }[]>`
      SELECT i.user_id FROM exam_invitations i
      JOIN users u ON u.id = i.user_id
      WHERE i.exam_id = ${examId}::uuid AND i.user_id IN (${ids})
        AND i.status = 'joined' AND u.status = 'active' AND u.deleted_at IS NULL
      ORDER BY i.id FOR SHARE OF i
    `
    return new Set(rows.map(row => row.user_id))
  }

  async markStarted(examId: string, studentId: string, startedAt: Date, tx?: Prisma.TransactionClient): Promise<void> {
    const { count } = await (tx ?? this.prisma).examInvitation.updateMany({
      where: { examId, userId: studentId, status: 'joined', startedAt: null },
      data: { startedAt },
    })
    if (count === 0) throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Invitation state changed. Reload and try again.')
  }

  async listParticipants(examId: string): Promise<ExamParticipant[]> {
    return this.prisma.examInvitation.findMany({
      where: { examId },
      select: { userId: true, email: true, status: true, startedAt: true },
    })
  }

  /** Eligible invitations per exam; an exam without any is missing from the map */
  async countEligible(examIds: readonly string[], tx?: Prisma.TransactionClient): Promise<Map<string, number>> {
    if (examIds.length === 0) return new Map()

    const rows = await (tx ?? this.prisma).examInvitation.groupBy({
      by: ['examId'],
      where: { examId: { in: [...examIds] }, status: { in: ELIGIBLE_STATUSES } },
      _count: { _all: true },
    })
    return new Map(rows.map((row) => [row.examId, row._count._all]))
  }

  /** A student's invitation to one exam, for the access guards */
  async findForStudent(examId: string, userId: string): Promise<{ id: string; status: ExamInvitationStatus } | null> {
    return this.prisma.examInvitation.findFirst({
      where: { examId, userId },
      select: { id: true, status: true },
    })
  }

  /** The exams a student joined or asked to join, for their dashboard */
  async listForStudent(userId: string): Promise<StudentInvitation[]> {
    const rows = await this.prisma.examInvitation.findMany({
      where: { userId, status: { in: ['joined', 'pending_approval'] } },
      select: { examId: true, status: true },
    })
    return rows.map((row) => ({ examId: row.examId, status: row.status as StudentExamAccess }))
  }
}
