import { Injectable } from '@nestjs/common'
import type { Prisma } from '../../generated/prisma/client'

@Injectable()
export class SystemGateReadService {
  /** The latest persisted System Check is the authoritative readiness observation. */
  async hasPassed(tx: Prisma.TransactionClient, attemptId: string): Promise<boolean> {
    const latest = await tx.systemCheck.findFirst({
      where: { attemptId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { passed: true },
    })
    return latest?.passed === true
  }
}
