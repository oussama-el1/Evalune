import type {
  ExamInvitationStatus,
  ExamStatus,
  InvitationPolicy as ContractInvitationPolicy,
  JoinLinkState,
} from '@evalune/contracts'
import type { ExamJoinInfo } from '../exams/exams.service'

export type LinkedExam = ExamJoinInfo & { code: string; windowStartsAt: Date; windowEndsAt: Date; durationMinutes: number }

export function isLinkedExam(exam: ExamJoinInfo): exam is LinkedExam {
  if (exam.status === 'draft' || exam.code === null) return false
  return exam.windowStartsAt !== null && exam.windowEndsAt !== null && exam.durationMinutes !== null
}

export const InvitationPolicy = { maxEmailsPerRequest: 200, maxCapacity: 5000 } as const satisfies typeof ContractInvitationPolicy

const JOINABLE_EXAM_STATUSES: readonly ExamStatus[] = ['published', 'open']

export const PLACE_HOLDING_STATUSES: readonly ExamInvitationStatus[] = ['joined', 'pending_approval']

export const JOINABLE_INVITATION_STATUSES: readonly ExamInvitationStatus[] = ['invited', 'opened']

interface ExamTiming {
  status: ExamStatus
  windowEndsAt: Date
}

export function isJoinOpen(exam: ExamTiming, organizationActive: boolean, now: Date): boolean {
  if (!organizationActive) return false
  if (!JOINABLE_EXAM_STATUSES.includes(exam.status)) return false
  return now < exam.windowEndsAt
}

export function isFull(capacity: number | null, placesTaken: number): boolean {
  return capacity !== null && placesTaken >= capacity
}

interface LinkStateInput {
  joinOpen: boolean
  linkEnabled: boolean
  capacity: number | null
  placesTaken: number
}

export function linkStateOf(input: LinkStateInput): JoinLinkState {
  if (!input.joinOpen) return 'closed'
  if (!input.linkEnabled) return 'invite_only'
  if (isFull(input.capacity, input.placesTaken)) return 'full'
  return 'open'
}
