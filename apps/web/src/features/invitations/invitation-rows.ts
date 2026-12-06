import type { ChipTone, IconName } from '@evalune/ui'
import type { ExamInvitation, ExamStatus } from '@evalune/contracts'

export type RowState = 'invited' | 'opened' | 'pending_approval' | 'joined' | 'started' | 'denied' | 'revoked'

export const ROW_STATES: { state: RowState; label: string; tone: ChipTone; icon: IconName }[] = [
  { state: 'invited', label: 'Invited', tone: 'neutral', icon: 'invite' },
  { state: 'opened', label: 'Opened', tone: 'info', icon: 'eye' },
  { state: 'pending_approval', label: 'Pending approval', tone: 'warning', icon: 'clock' },
  { state: 'joined', label: 'Joined', tone: 'success', icon: 'check' },
  { state: 'started', label: 'Started', tone: 'brand', icon: 'play' },
  { state: 'denied', label: 'Declined', tone: 'error', icon: 'x' },
  { state: 'revoked', label: 'Revoked', tone: 'neutral', icon: 'x' },
]

export function rowState(row: ExamInvitation): RowState {
  if (row.startedAt && row.status === 'joined') return 'started'
  return row.status
}

export function rowLook(row: ExamInvitation) {
  const state = rowState(row)
  return ROW_STATES.find((look) => look.state === state)!
}

export function canResend(row: ExamInvitation): boolean {
  return row.status === 'invited' || row.status === 'opened'
}

export function canRevoke(row: ExamInvitation): boolean {
  return row.status !== 'denied' && row.status !== 'revoked' && row.startedAt === null
}

export function canInviteAgain(row: ExamInvitation): boolean {
  return (row.status === 'denied' || row.status === 'revoked') && row.startedAt === null
}

export function isWaiting(row: ExamInvitation): boolean {
  return row.status === 'pending_approval'
}

export function examAcceptsChanges(exam: { status: ExamStatus; windowEndsAt: string | null }, now: Date): boolean {
  if (exam.status === 'draft') return true
  if (exam.status !== 'published' && exam.status !== 'open') return false
  return exam.windowEndsAt === null || new Date(exam.windowEndsAt) > now
}

export function matchesSearch(row: ExamInvitation, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  return row.email.includes(needle) || (row.user?.name.toLowerCase().includes(needle) ?? false)
}
