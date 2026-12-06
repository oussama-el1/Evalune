import type { StudentExam, StudentExamAttempt } from '@evalune/contracts'
import { formatMoment } from '@/components/exam/exam-dates'
import { secureExamPath } from './StudentExamSession'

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

export type StudentExamGroup = StudentExamTab | 'in-progress'

function examGroup(exam: StudentExam): StudentExamGroup {
  const action = attemptEntry(exam.id, exam.myAttempt)
  if (action?.kind === 'recovery') {
    if (!action.completed) return 'in-progress'
    return exam.status === 'results_published' ? 'past' : 'awaiting'
  }
  return TAB_OF_STATUS[exam.status]
}

/** The API sends the earliest window first. History shows the newest windows first. */
export function examsInTab(exams: StudentExam[], group: StudentExamGroup): StudentExam[] {
  const shown = exams.filter((exam) => examGroup(exam) === group)
  return group === 'awaiting' || group === 'past' ? shown.reverse() : shown
}

export function nextExam(exams: StudentExam[]): StudentExam | null {
  const active = examsInTab(exams, 'in-progress')
  const upcoming = examsInTab(exams, 'upcoming').filter((exam) => exam.myStatus === 'joined'
    && ['before_lobby', 'lobby', 'start'].includes(exam.entryAvailability))
  return active.find((exam) => !exam.myAttempt?.deadlineReached) ?? upcoming.find((exam) => studentExamAction(exam).kind === 'lobby')
    ?? upcoming[0] ?? null
}

export function detailsPath(exam: StudentExam): string {
  return `/student/exams/${encodeURIComponent(exam.id)}`
}

type RecoveryAction = { kind: 'recovery'; label: string; to: string; statusLabel: string; completed: boolean }
export type StudentExamAction = RecoveryAction | { kind: 'lobby'; label: string; to: string }
  | { kind: 'disabled'; label: string }

/** Also used with a fresh System Check policy response when a bookmarked Lobby is stale. */
export function attemptEntry(examId: string, attempt?: Pick<StudentExamAttempt, 'id' | 'status'>
  & Partial<Pick<StudentExamAttempt, 'deadlineReached'>> | null): RecoveryAction | null {
  if (!attempt || attempt.status === 'invited' || attempt.status === 'ready') return null
  const to = secureExamPath(examId, attempt.id)
  switch (attempt.status) {
    case 'submitted':
    case 'flagged':
    case 'graded':
      return { kind: 'recovery', label: 'View attempt status', to, completed: true, statusLabel: {
        submitted: 'Submitted', flagged: 'Flagged for review', graded: 'Graded',
      }[attempt.status] }
    case 'in_progress':
    case 'disconnected':
    case 'locked': {
      const statusLabel = attempt.deadlineReached ? 'Time limit reached' : {
        in_progress: 'In progress', disconnected: 'Disconnected', locked: 'Locked',
      }[attempt.status]
      return { kind: 'recovery', label: attempt.deadlineReached || attempt.status === 'locked'
        ? 'View attempt status' : 'Resume exam', to, statusLabel, completed: false }
    }
    default:
      return null
  }
}

export function studentExamAction(exam: StudentExam): StudentExamAction {
  if (exam.myStatus === 'pending_approval') return { kind: 'disabled', label: 'Waiting for approval' }
  if (exam.status === 'cancelled' || exam.entryAvailability === 'unavailable') return { kind: 'disabled', label: 'Unavailable' }
  const recovery = attemptEntry(exam.id, exam.myAttempt)
  if (recovery) return recovery
  if (exam.entryAvailability === 'lobby' || exam.entryAvailability === 'start') {
    return { kind: 'lobby', label: 'Go to lobby', to: `${detailsPath(exam)}/lobby` }
  }
  if (exam.entryAvailability === 'before_lobby') return { kind: 'disabled', label: `Lobby opens ${formatMoment(exam.lobbyOpensAt)}` }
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
  const activeCount = examsInTab(exams, 'in-progress').length
  if (activeCount) return activeCount === 1 ? 'You have one attempt in progress.' : `You have ${activeCount} attempts in progress.`
  const openCount = examsInTab(exams, 'upcoming').filter((exam) => exam.entryAvailability === 'start' && exam.myStatus === 'joined').length
  if (openCount === 1) return 'One exam is open now.'
  if (openCount > 1) return `${openCount} exams are open now.`

  const next = nextExam(exams)
  if (next?.entryAvailability === 'lobby') return 'You can enter the lobby for your next exam.'
  if (next && next.entryAvailability === 'before_lobby') return `Your next exam opens ${formatMoment(next.windowStartsAt)}.`
  return 'No upcoming exams.'
}

/** "1 question", "32 questions" */
export function countOf(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

export function typeLabel(exam: StudentExam): string {
  return exam.type === 'remote' ? 'Remote' : 'On-site'
}
