import { TeacherExamSort, type IntegrityEventType, type LiveMonitorAttempt, type TeacherExamListItem } from '@evalune/contracts'
import type { GradingExamSummary } from '@/features/ai-correction/grading-types'
import { formatMoment } from '@/components/exam/exam-dates'
import { readManageableExams } from '@/features/invitations/invitations-index-data'
import { readLiveAttempts } from '@/features/live-monitor/api'
import { readTeacherExamList } from '@/features/search/exams-index/exams-index-api'
import { ApiError, api } from '@/lib/api'

export const DRAFTS_PATH = '/teacher/exams?status=draft'

export type UpcomingFilter = 'all' | 'open' | 'published'

export interface AwaitingReview {
  answerCount: number
  examCount: number
}

/** The latest alert of one student in one of the teacher's open exams. */
export interface DashboardAlert {
  attemptId: string
  examId: string
  examTitle: string
  studentName: string
  type: IntegrityEventType
  occurredAt: string
  locked: boolean
  serious: boolean
}

export interface TeacherDashboardData {
  examCount: number
  upcoming: TeacherExamListItem[]
  drafts: TeacherExamListItem[]
  draftCount: number
  awaitingReview: AwaitingReview
  alerts: DashboardAlert[]
}

/** The signed-in teacher's own exams in this organization, short answers to review and live alerts. */
export async function readTeacherDashboard(
  organizationId: string,
  userId: string,
  signal: AbortSignal,
): Promise<TeacherDashboardData> {
  const upcoming = await readManageableExams(organizationId, userId, signal)
  const newest = { q: '', sort: TeacherExamSort.newest, page: 1 }
  const [all, drafts, grading, alerts] = await Promise.all([
    readTeacherExamList(organizationId, userId, newest, signal),
    readTeacherExamList(organizationId, userId, { ...newest, status: 'draft' }, signal),
    api<GradingExamSummary[]>(`/grading/exams?organizationId=${encodeURIComponent(organizationId)}`, { signal }),
    readAlerts(upcoming.filter((exam) => exam.status === 'open'), signal),
  ])
  return {
    examCount: all.meta.total,
    upcoming,
    drafts: drafts.items,
    draftCount: drafts.meta.total,
    awaitingReview: awaitingReview(grading),
    alerts,
  }
}

function awaitingReview(exams: GradingExamSummary[]): AwaitingReview {
  const waiting = exams.filter((exam) => exam.pendingReviewCount > 0)
  const answerCount = waiting.reduce((sum, exam) => sum + exam.pendingReviewCount, 0)
  return { answerCount, examCount: waiting.length }
}

async function readAlerts(openExams: TeacherExamListItem[], signal: AbortSignal): Promise<DashboardAlert[]> {
  const perExam = await Promise.all(openExams.map((exam) => readExamAlerts(exam, signal)))
  return perExam.flat().sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
}

async function readExamAlerts(exam: TeacherExamListItem, signal: AbortSignal): Promise<DashboardAlert[]> {
  try {
    const page = await readLiveAttempts(exam.id, { page: 1, alerts: true, search: '' }, signal)
    return page.attempts.flatMap((attempt: LiveMonitorAttempt): DashboardAlert[] => {
      const alert = attempt.latestAlert
      if (!alert) return []
      return [{
        attemptId: attempt.attemptId,
        examId: exam.id,
        examTitle: exam.title,
        studentName: attempt.studentName,
        type: alert.type,
        occurredAt: alert.occurredAt,
        locked: attempt.status === 'locked',
        serious: attempt.status === 'locked' || alert.severity === 'high',
      }]
    })
  } catch (error) {
    // The exam closed between the two requests: it has no live alerts any more.
    if (error instanceof ApiError && (error.status === 404 || error.status === 409)) return []
    throw error
  }
}

export function hasNoExams(data: TeacherDashboardData): boolean {
  return data.examCount === 0
}

export function alertNote(alerts: DashboardAlert[]): string | undefined {
  const locked = alerts.filter((alert) => alert.locked).length
  if (locked === 0) return undefined
  return locked === 1 ? '1 student locked' : `${locked} students locked`
}

export function reviewNote(review: AwaitingReview): string | undefined {
  if (review.answerCount === 0) return undefined
  return review.examCount === 1 ? 'In 1 exam' : `In ${review.examCount} exams`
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
