// Owner: Member 3
// The overview's "Integrity" panel (design TeacherGradingOverview): the students whose case is still open.
import type { GradingIntegrityCasePreview } from '@evalune/contracts'
import type { ExamSessionsService } from '../exam-sessions/exam-sessions.service'
import type { IntegrityService } from '../integrity/integrity.service'
import type { UsersService } from '../users/users.service'

/** The label the design shows for a case opened from a similarity pair (US-36). */
export const SIMILAR_ANSWERS_LABEL = 'SIMILAR_ANSWERS'

/**
 * Open integrity cases of the exam, oldest first: the same rule US-38 uses to block publishing.
 * The label is `SIMILAR_ANSWERS` for a case opened from a similarity pair, otherwise the student's latest
 * counted violation (`FULLSCREEN_EXIT`, …), or null.
 */
export async function loadIntegrityPreview(
  integrity: Pick<IntegrityService, 'listOpenCases'>,
  sessions: Pick<ExamSessionsService, 'getStudentIds'>,
  users: Pick<UsersService, 'getSummaries'>,
  examId: string,
): Promise<GradingIntegrityCasePreview[]> {
  const cases = await integrity.listOpenCases(examId)
  if (cases.length === 0) return []

  const studentOf = await sessions.getStudentIds(cases.map((row) => row.attemptId))
  const names = new Map(
    (await users.getSummaries([...new Set(studentOf.values())])).map((user) => [user.id, user.name]),
  )

  return cases.map((row) => ({
    id: row.id,
    attemptId: row.attemptId,
    studentName: names.get(studentOf.get(row.attemptId) ?? '') ?? 'Unknown student',
    label: row.source === 'similarity' ? SIMILAR_ANSWERS_LABEL : row.latestViolationType,
  }))
}
