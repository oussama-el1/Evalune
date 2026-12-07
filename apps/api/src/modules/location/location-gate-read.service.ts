import { Injectable } from '@nestjs/common'
import type { Prisma } from '../../generated/prisma/client'

@Injectable()
export class LocationGateReadService {
  readIntegrityEvidence(tx: Prisma.TransactionClient, examId: string, attemptId: string) {
    return tx.locationCheck.findMany({
      where: { examId, attemptId },
      select: { id: true, method: true, kind: true, passed: true, checkedAt: true, distanceM: true, failureReason: true },
    })
  }

  /** Active evidence only. Initial checks and manual admission do not move the recheck schedule. */
  async latestRecheckAt(tx: Prisma.TransactionClient, examId: string, attemptId: string): Promise<Date | null> {
    const row = await tx.locationCheck.findFirst({
      where: { examId, attemptId, kind: 'recheck' },
      orderBy: { checkedAt: 'desc' },
      select: { checkedAt: true },
    })
    return row?.checkedAt ?? null
  }

  /** Read the latest persisted initial check batch inside the caller's transaction. */
  async hasPassed(tx: Prisma.TransactionClient, examId: string, attemptId: string): Promise<boolean> {
    const rule = await tx.locationRule.findUnique({
      where: { examId },
      select: { mapEnabled: true, networkEnabled: true, roomCodeEnabled: true },
    })
    if (!rule) return false
    const required = [
      rule.mapEnabled ? 'map_area' : null,
      rule.networkEnabled ? 'school_network' : null,
      rule.roomCodeEnabled ? 'room_code' : null,
    ].filter((method): method is 'map_area' | 'school_network' | 'room_code' => method !== null)
    if (required.length === 0) return false
    const latest = await tx.locationCheck.findFirst({
      where: { attemptId, examId, kind: 'initial', method: { not: 'manual' } }, orderBy: [{ checkedAt: 'desc' }, { id: 'desc' }],
      select: { checkedAt: true },
    })
    if (!latest) return false
    const batch = await tx.locationCheck.findMany({
      where: { attemptId, examId, kind: 'initial', method: { not: 'manual' }, checkedAt: latest.checkedAt },
      select: { method: true, passed: true },
    })
    // Timestamp collisions can reject a valid batch but cannot turn a failed check into a pass.
    return batch.every((check) => check.passed) && required.every((method) => batch.some((check) => check.method === method))
  }
}
