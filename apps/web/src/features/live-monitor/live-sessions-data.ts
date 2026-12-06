import type { TeacherExamListItem } from '@evalune/contracts'
import { readManageableExams } from '@/features/invitations/invitations-index-data'

/** Open exams, and published exams that start before the end of today, Open first then by start (E19). */
export async function readLiveSessions(
  organizationId: string,
  userId: string,
  signal: AbortSignal,
): Promise<TeacherExamListItem[]> {
  const exams = await readManageableExams(organizationId, userId, signal)
  const endOfToday = endOfDay(new Date())
  return exams.filter((exam) => exam.status === 'open' || startsBy(exam, endOfToday))
}

function startsBy(exam: TeacherExamListItem, limit: Date): boolean {
  return exam.windowStartsAt !== null && Date.parse(exam.windowStartsAt) <= limit.getTime()
}

function endOfDay(day: Date): Date {
  const end = new Date(day)
  end.setHours(23, 59, 59, 999)
  return end
}

export function monitorPath(examId: string): string {
  return `/teacher/exams/${encodeURIComponent(examId)}/monitor`
}

export function roomCodePath(examId: string): string {
  return `/teacher/exams/${encodeURIComponent(examId)}/room-code`
}
