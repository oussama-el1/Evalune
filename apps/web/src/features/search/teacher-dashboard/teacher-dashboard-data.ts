import { TeacherExamSort, type TeacherExamListItem } from '@evalune/contracts'
import { formatMoment } from '@/components/exam/exam-dates'
import { readManageableExams } from '@/features/invitations/invitations-index-data'
import { readTeacherExamList } from '@/features/search/exams-index/exams-index-api'

export const DRAFTS_PATH = '/teacher/exams?status=draft'

export type UpcomingFilter = 'all' | 'open' | 'published'

export interface TeacherDashboardData {
  upcoming: TeacherExamListItem[]
  drafts: TeacherExamListItem[]
  draftCount: number
}

/** The signed-in teacher's own exams in this organization: Open and Published, then the newest drafts. */
export async function readTeacherDashboard(
  organizationId: string,
  userId: string,
  signal: AbortSignal,
): Promise<TeacherDashboardData> {
  const upcoming = await readManageableExams(organizationId, userId, signal)
  const query = { q: '', status: 'draft' as const, sort: TeacherExamSort.newest, page: 1 }
  const drafts = await readTeacherExamList(organizationId, userId, query, signal)
  return { upcoming, drafts: drafts.items, draftCount: drafts.meta.total }
}

export function hasNoExams(data: TeacherDashboardData): boolean {
  return data.upcoming.length === 0 && data.draftCount === 0
}

/** The sentence under the greeting. */
export function dashboardSummary(upcoming: TeacherExamListItem[]): string {
  const openCount = upcoming.filter((exam) => exam.status === 'open').length
  if (openCount === 1) return 'One exam is open now.'
  if (openCount > 1) return `${openCount} exams are open now.`

  const next = upcoming.find((exam) => exam.windowStartsAt !== null)
  if (next?.windowStartsAt) return `Your next exam opens ${formatMoment(next.windowStartsAt)}.`
  return 'No exams are scheduled.'
}

export function typeLabel(exam: TeacherExamListItem): string {
  return exam.type === 'remote' ? 'Remote' : 'On-site'
}

export function draftPath(exam: TeacherExamListItem): string {
  return `/teacher/exams/${encodeURIComponent(exam.id)}/edit/basics`
}

export function upcomingCounts(exams: TeacherExamListItem[]): Record<UpcomingFilter, number> {
  const open = exams.filter((exam) => exam.status === 'open').length
  return { all: exams.length, open, published: exams.length - open }
}

export function filterUpcoming(exams: TeacherExamListItem[], filter: UpcomingFilter): TeacherExamListItem[] {
  if (filter === 'all') return exams
  return exams.filter((exam) => exam.status === filter)
}
