// Owner: Member 3
// The overview's "Integrity" panel (design TeacherGradingOverview): the students whose case is still open.
import type { GradingIntegrityCasePreview } from '@evalune/contracts'
import type { Prisma } from '../../generated/prisma/client'
import type { PrismaService } from '../../prisma/prisma.service'
import type { UsersService } from '../users/users.service'

type Db = Prisma.TransactionClient | PrismaService

/** The label the design shows for a case opened from a similarity pair (US-36). */
export const SIMILAR_ANSWERS_LABEL = 'SIMILAR_ANSWERS'

/**
 * Open integrity cases of the exam, oldest first: the same rule US-38 uses to block publishing.
 * The label is `SIMILAR_ANSWERS` for a case opened from a similarity pair, otherwise the student's latest
 * counted violation (`FULLSCREEN_EXIT`, …), or null.
 *
 * TODO(Member 4, C7): integrity_cases and integrity_events are Member 4's tables. We only read them, as
 * US-38 does. Swap for an IntegrityService read method (e.g. `listOpenCases(examId)`) when it exists.
 */
export async function loadIntegrityPreview(
  db: Db,
  users: Pick<UsersService, 'getSummaries'>,
  examId: string,
): Promise<GradingIntegrityCasePreview[]> {
  const cases = await db.integrityCase.findMany({
    where: { examId, status: 'open' },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { id: true, attemptId: true, source: true },
  })
  if (cases.length === 0) return []

  const attemptIds = [...new Set(cases.map((row) => row.attemptId))]
  const [attempts, events] = await Promise.all([
    db.attempt.findMany({ where: { id: { in: attemptIds } }, select: { id: true, studentId: true } }),
    db.integrityEvent.findMany({
      where: { attemptId: { in: attemptIds }, countsAsViolation: true },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      select: { attemptId: true, type: true },
    }),
  ])
  const studentOf = new Map(attempts.map((row) => [row.id, row.studentId]))
  const names = new Map(
    (await users.getSummaries([...new Set(attempts.map((row) => row.studentId))])).map((user) => [user.id, user.name]),
  )
  const latestEvent = new Map<string, string>()
  for (const event of events) if (!latestEvent.has(event.attemptId)) latestEvent.set(event.attemptId, event.type)

  return cases.map((row) => ({
    id: row.id,
    attemptId: row.attemptId,
    studentName: names.get(studentOf.get(row.attemptId) ?? '') ?? 'Unknown student',
    label: row.source === 'similarity' ? SIMILAR_ANSWERS_LABEL : latestEvent.get(row.attemptId) ?? null,
  }))
}
