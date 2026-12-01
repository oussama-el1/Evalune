// Owner: Member 1
import { Injectable } from '@nestjs/common'
import type { CanStartResult, ExamInvitationStatus, StudentExamAccess } from '@evalune/contracts'
import { PrismaService } from '../../prisma/prisma.service'
import { InvitationDeliveryService } from './invitation-delivery.service'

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

  async markStarted(examId: string, studentId: string, startedAt: Date): Promise<void> {
    await this.prisma.examInvitation.updateMany({
      where: { examId, userId: studentId, startedAt: null },
      data: { startedAt },
    })
  }

  async listParticipants(examId: string): Promise<ExamParticipant[]> {
    return this.prisma.examInvitation.findMany({
      where: { examId },
      select: { userId: true, email: true, status: true, startedAt: true },
    })
  }

  /** The exams a student joined or asked to join, for their dashboard */
  async listForStudent(userId: string): Promise<StudentInvitation[]> {
    const rows = await this.prisma.examInvitation.findMany({
      where: { userId, status: { in: ['joined', 'pending_approval'] } },
      select: { examId: true, status: true },
    })
    // The where clause keeps only these two statuses.
    return rows.map((row) => ({ examId: row.examId, status: row.status as StudentExamAccess }))
  }
}
