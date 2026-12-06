import type { OrganizationInvitation, OrganizationInvitationStatus, UserSummary } from '@evalune/contracts'
import type { Prisma } from '../../generated/prisma/client'

export const invitationSelect = {
  id: true,
  email: true,
  status: true,
  invitedById: true,
  expiresAt: true,
  createdAt: true,
} satisfies Prisma.OrganizationInvitationSelect

export type InvitationRow = Prisma.OrganizationInvitationGetPayload<{ select: typeof invitationSelect }>

export function effectiveStatus(row: Pick<InvitationRow, 'status' | 'expiresAt'>, now: Date): OrganizationInvitationStatus {
  const isPastExpiry = row.expiresAt.getTime() <= now.getTime()
  if (row.status === 'pending' && isPastExpiry) return 'expired'
  return row.status
}

export function toOrganizationInvitation(row: InvitationRow, invitedBy: UserSummary | null, now: Date): OrganizationInvitation {
  return {
    id: row.id,
    email: row.email,
    status: effectiveStatus(row, now),
    invitedBy,
    expiresAt: row.expiresAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  }
}
