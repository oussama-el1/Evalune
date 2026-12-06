import type { ExamInvitation, InvitationExam, UserSummary } from '@evalune/contracts'
import type { ExamInvitation as InvitationRow } from '../../generated/prisma/client'
import type { ExamSummary } from '../exams/exams.service'
import type { UserSummaryWithEmail } from '../users/users.types'

export function toExamInvitation(row: InvitationRow, user: UserSummaryWithEmail | undefined): ExamInvitation {
  return {
    id: row.id,
    email: row.email,
    user: user ? toUserSummary(user) : null,
    source: row.source,
    status: row.status,
    sendCount: row.sendCount,
    lastSentAt: toIso(row.lastSentAt),
    openedAt: toIso(row.openedAt),
    joinedAt: toIso(row.joinedAt),
    approvedAt: toIso(row.approvedAt),
    deniedAt: toIso(row.deniedAt),
    startedAt: toIso(row.startedAt),
    revokedAt: toIso(row.revokedAt),
    createdAt: row.createdAt.toISOString(),
  }
}

export function toInvitationExam(exam: ExamSummary, organizationId: string): InvitationExam {
  return {
    id: exam.id,
    organizationId,
    title: exam.title,
    status: exam.status,
    type: exam.type,
    code: exam.code,
    windowStartsAt: toIso(exam.windowStartsAt),
    windowEndsAt: toIso(exam.windowEndsAt),
  }
}

function toUserSummary({ id, name, avatarUrl }: UserSummaryWithEmail): UserSummary {
  return { id, name, avatarUrl }
}

function toIso(date: Date | null): string | null {
  return date?.toISOString() ?? null
}
