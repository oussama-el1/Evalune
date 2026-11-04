// Exam invitations and joining (Member 1). Enum values match apps/api/prisma/schema.prisma exactly (docs/database.md#enumerations).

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
