// Owner: Member 2
import { Injectable } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'

/**
 * Started by Member 1 with the one method the organizations module needs (decisions O3, O4), using
 * the signature agreed in docs/architecture.md. Member 2 owns this service and extends it.
 */
@Injectable()
export class ExamsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Number of exams that are Published, Open, Closed or In review: they block removing their owner or deleting the organization. */
  async countActive(filter: { organizationId: string; ownerId?: string }): Promise<number> {
    return this.prisma.exam.count({
      where: {
        organizationId: filter.organizationId,
        ...(filter.ownerId && { ownerId: filter.ownerId }),
        status: { in: ['published', 'open', 'closed', 'in_review'] },
      },
    })
  }
}
