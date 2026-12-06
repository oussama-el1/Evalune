import { TeacherExamSort, type ExamStatus, type TeacherExamListItem } from '@evalune/contracts'
import { readTeacherExamList } from '@/features/search/exams-index/exams-index-api'

// Invitations can be managed while students can still join: Open first, then Published.
const MANAGEABLE_STATUSES: ExamStatus[] = ['open', 'published']

/** The teacher's own Open and Published exams in this organization, every page. */
export async function readManageableExams(
  organizationId: string,
  userId: string,
  signal: AbortSignal,
): Promise<TeacherExamListItem[]> {
  const exams: TeacherExamListItem[] = []
  for (const status of MANAGEABLE_STATUSES) {
    const ofStatus = await readAllPages(organizationId, userId, status, signal)
    exams.push(...ofStatus.sort(bySoonestStart))
  }
  return withoutDuplicates(exams)
}

async function readAllPages(
  organizationId: string,
  userId: string,
  status: ExamStatus,
  signal: AbortSignal,
): Promise<TeacherExamListItem[]> {
  const items: TeacherExamListItem[] = []
  for (let page = 1; ; page += 1) {
    const query = { q: '', status, sort: TeacherExamSort.newest, page }
    const answer = await readTeacherExamList(organizationId, userId, query, signal)
    items.push(...answer.items)
    if (page >= answer.meta.pageCount) return items
  }
}

// Soonest start first; an exam without a start time goes last.
function bySoonestStart(a: TeacherExamListItem, b: TeacherExamListItem): number {
  if (a.windowStartsAt === b.windowStartsAt) return a.title.localeCompare(b.title)
  if (a.windowStartsAt === null) return 1
  if (b.windowStartsAt === null) return -1
  return Date.parse(a.windowStartsAt) - Date.parse(b.windowStartsAt)
}

// An exam published while the pages were read can appear twice.
function withoutDuplicates(exams: TeacherExamListItem[]): TeacherExamListItem[] {
  const seen = new Set<string>()
  return exams.filter((exam) => {
    if (seen.has(exam.id)) return false
    seen.add(exam.id)
    return true
  })
}
