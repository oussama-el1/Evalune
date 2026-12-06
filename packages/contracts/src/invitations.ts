// Exam invitations and joining (Member 1). Enum values match apps/api/prisma/schema.prisma exactly (docs/database.md#enumerations).

import type { UserSummary } from './accounts'
import type { ExamStatus, ExamType } from './exams'

export const InvitationSource = {
  email: 'email',
  link: 'link',
} as const
export type InvitationSource = (typeof InvitationSource)[keyof typeof InvitationSource]

export const ExamInvitationStatus = {
  invited: 'invited',
  opened: 'opened',
  pending_approval: 'pending_approval',
  joined: 'joined',
  denied: 'denied',
  revoked: 'revoked',
} as const
export type ExamInvitationStatus = (typeof ExamInvitationStatus)[keyof typeof ExamInvitationStatus]

export const InvitationPolicy = {
  maxEmailsPerRequest: 200,
  maxCapacity: 5000,
} as const

export interface ExamInvitation {
  id: string
  email: string
  user: UserSummary | null
  source: InvitationSource
  status: ExamInvitationStatus
  sendCount: number
  lastSentAt: string | null
  openedAt: string | null
  joinedAt: string | null
  approvedAt: string | null
  deniedAt: string | null
  startedAt: string | null
  revokedAt: string | null
  createdAt: string
}

export interface InvitationExam {
  id: string
  organizationId: string
  title: string
  status: ExamStatus
  type: ExamType
  code: string | null
  windowStartsAt: string | null
  windowEndsAt: string | null
}

/** `GET /exams/{examId}/invitations` */
export interface ExamInvitationList {
  exam: InvitationExam
  items: ExamInvitation[]
}

/** `POST /exams/{examId}/invitations/bulk` */
export interface InviteStudentsRequest {
  emails: string[]
}

export interface InviteStudentsResult {
  invited: ExamInvitation[]
  alreadyInvited: string[]
}

/** `GET` and `PUT /exams/{examId}/join-link` */
export interface ExamJoinLink {
  url: string | null
  code: string | null
  enabled: boolean
  requiresApproval: boolean
  capacity: number | null
  joinedCount: number
}

export interface UpdateExamJoinLinkRequest {
  enabled: boolean
  requiresApproval: boolean
  capacity: number | null
}

export const JoinLinkState = {
  open: 'open',
  invite_only: 'invite_only',
  closed: 'closed',
  full: 'full',
} as const
export type JoinLinkState = (typeof JoinLinkState)[keyof typeof JoinLinkState]

/** `GET /public/exams/join/{code}` */
export interface PublicExamSummary {
  code: string
  title: string
  organizationName: string
  type: ExamType
  status: ExamStatus
  windowStartsAt: string
  windowEndsAt: string
  durationMinutes: number
  requiresApproval: boolean
  linkState: JoinLinkState
  me: { status: ExamInvitationStatus } | null
  invitedEmail: string | null
}

/** `POST /public/exams/join/{code}` */
export interface JoinExamResult {
  status: typeof ExamInvitationStatus.joined | typeof ExamInvitationStatus.pending_approval
}

export interface CanStartResult {
  allowed: boolean
  reason?: 'not_invited' | 'not_joined' | 'revoked' | 'denied'
}
