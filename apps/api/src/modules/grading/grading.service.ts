import { Injectable } from '@nestjs/common'
import type { ExamStatus, ExamType } from '@evalune/contracts'
import { PrismaService } from '../../prisma/prisma.service'

export interface GradingExamSummary {
  id: string
  title: string
  status: ExamStatus
  type: ExamType
  code: string | null
  windowStartsAt: string | null
  windowEndsAt: string | null
  scheduledDate: string
  submittedCount: number
  studentCount: number
  pendingReviewCount: number
}

@Injectable()
export class GradingService {
  constructor(private readonly prisma: PrismaService) {}

  async listExams(teacherId: string): Promise<GradingExamSummary[]> {
    const exams = await this.prisma.exam.findMany({
      where: {
        ownerId: teacherId,
        archivedAt: null,
        status: { in: ['published', 'open', 'closed', 'in_review'] },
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
        _count: {
          select: {
            invitations: { where: { status: { in: ['invited', 'opened', 'joined'] } } },
            attempts: { where: { submittedAt: { not: null } } },
            answerGrades: { where: { aiStatus: { not: null }, confirmedAt: null } },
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
      scheduledDate: exam.windowStartsAt
        ? exam.windowStartsAt.toLocaleDateString('en-GB', {
            weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
          })
        : 'Not scheduled',
      submittedCount: exam._count.attempts,
      studentCount: exam._count.invitations,
      pendingReviewCount: exam._count.answerGrades,
    }))
  }
}
