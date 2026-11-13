// Organizations (Member 1). Enum values match apps/api/prisma/schema.prisma exactly (docs/database.md#enumerations).

export const OrganizationStatus = {
  active: 'active',
  suspended: 'suspended',
} as const
export type OrganizationStatus = (typeof OrganizationStatus)[keyof typeof OrganizationStatus]

export const MembershipRole = {
  owner: 'owner',
  member: 'member',
} as const
export type MembershipRole = (typeof MembershipRole)[keyof typeof MembershipRole]

export const OrganizationInvitationStatus = {
  pending: 'pending',
  accepted: 'accepted',
  revoked: 'revoked',
  expired: 'expired',
} as const
export type OrganizationInvitationStatus = (typeof OrganizationInvitationStatus)[keyof typeof OrganizationInvitationStatus]

export interface UserOrganization {
  id: string
  name: string
  role: MembershipRole
}
