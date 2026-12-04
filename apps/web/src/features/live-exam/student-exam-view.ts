import type { StudentExam } from '@evalune/contracts'
import { formatMoment } from '@/components/exam/exam-dates'

export type StudentExamTab = 'upcoming' | 'awaiting' | 'past'

export const STUDENT_EXAM_TABS: { value: StudentExamTab; label: string }[] = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'awaiting', label: 'Awaiting results' },
  { value: 'past', label: 'Past' },
]

const TAB_OF_STATUS: Record<StudentExam['status'], StudentExamTab> = {
  published: 'upcoming',
  open: 'upcoming',
  cancelled: 'upcoming',
  closed: 'awaiting',
  in_review: 'awaiting',
  results_published: 'past',
}

export function tabFrom(value: string | null): StudentExamTab {
  return STUDENT_EXAM_TABS.some((tab) => tab.value === value) ? (value as StudentExamTab) : 'upcoming'
}

/** The API sends the earliest window first: upcoming keeps that order, finished exams show the newest first. */
export function examsInTab(exams: StudentExam[], tab: StudentExamTab): StudentExam[] {
  const inTab = exams.filter((exam) => TAB_OF_STATUS[exam.status] === tab)
  return tab === 'upcoming' ? inTab : [...inTab].reverse()
}

export function isReady(exam: StudentExam): boolean {
  return exam.myStatus === 'joined' && (exam.status === 'open' || exam.status === 'published')
}

/** The exam the banner shows: an open one first, else the next published one. */
export function nextExam(exams: StudentExam[]): StudentExam | null {
  const ready = exams.filter(isReady)
  return ready.find((exam) => exam.status === 'open') ?? ready[0] ?? null
}

export function lobbyPath(exam: StudentExam): string {
  return `/student/exams/${exam.id}/lobby`
}

export function detailsPath(exam: StudentExam): string {
  return `/student/exams/${exam.id}`
}

export type StartAction = { kind: 'lobby' } | { kind: 'disabled'; label: string }

/** The button under "When" on the details page. On-site exams open their lobby early for the location check. */
export function startActionFor(exam: StudentExam): StartAction {
  if (exam.status === 'cancelled') return { kind: 'disabled', label: 'Unavailable' }
  if (exam.myStatus === 'pending_approval') return { kind: 'disabled', label: 'Waiting for approval' }
  if (exam.status === 'open') return { kind: 'lobby' }
  if (exam.status === 'published' && exam.type === 'on_site') return { kind: 'lobby' }
  if (exam.status === 'published') return { kind: 'disabled', label: `Opens ${formatMoment(exam.windowStartsAt)}` }
  return { kind: 'disabled', label: 'This exam has ended' }
}

export function greeting(name: string, now: Date): string {
  const firstName = name.trim().split(/\s+/)[0] ?? ''
  const hour = now.getHours()
  const partOfDay = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
  return firstName ? `Good ${partOfDay}, ${firstName}` : `Good ${partOfDay}`
}

const todayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

/** "Thursday 1 October" */
export function formatToday(now: Date): string {
  return todayFormat.format(now)
}

/** The sentence under the greeting. */
export function dashboardSummary(exams: StudentExam[]): string {
  const ready = exams.filter(isReady)
  const openCount = ready.filter((exam) => exam.status === 'open').length
  if (openCount === 1) return 'One exam is open now.'
  if (openCount > 1) return `${openCount} exams are open now.`

  const next = ready[0]
  if (next) return `Your next exam opens ${formatMoment(next.windowStartsAt)}.`
  return 'No upcoming exams.'
}

/** "1 question", "32 questions" */
export function countOf(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

export function typeLabel(exam: StudentExam): string {
  return exam.type === 'remote' ? 'Remote' : 'On-site'
}
