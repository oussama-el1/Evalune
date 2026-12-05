// Owner: Member 2
import { Injectable } from '@nestjs/common'
import type { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'

@Injectable()
export class ExamSessionsService {
  constructor(private readonly prisma: PrismaService) {}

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
