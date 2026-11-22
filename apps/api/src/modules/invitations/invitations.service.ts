// Owner: Member 1
import { Injectable } from '@nestjs/common'
import type { CanStartResult } from '@evalune/contracts'
import { PrismaService } from '../../prisma/prisma.service'
import { InvitationDeliveryService } from './invitation-delivery.service'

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

  /** The exams a student joined */
  async listExamIdsForUser(userId: string): Promise<string[]> {
    const rows = await this.prisma.examInvitation.findMany({
      where: { userId, status: 'joined' },
      select: { examId: true },
    })
    return rows.map((row) => row.examId)
  }
}
