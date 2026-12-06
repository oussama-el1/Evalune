import type { UserSummary } from './accounts'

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

export interface Organization {
  id: string
  name: string
  status: OrganizationStatus
  myRole: MembershipRole
  memberCount: number
  createdAt: string
  updatedAt: string
}

export interface OrganizationMember {
  id: string
  user: UserSummary
  email: string
  role: MembershipRole
  createdAt: string
}

export interface OrganizationInvitation {
  id: string
  email: string
  status: OrganizationInvitationStatus
  invitedBy: UserSummary | null
  expiresAt: string
  createdAt: string
}

export interface OrganizationMembers {
  members: OrganizationMember[]
  invitations: OrganizationInvitation[]
}

export const OrganizationNamePolicy = {
  minLength: 3,
  maxLength: 100,
} as const

export const MAX_INVITES_PER_REQUEST = 20

export interface CreateOrganizationRequest {
  name: string
}

export interface UpdateOrganizationRequest {
  name: string
}

export interface InviteTeachersRequest {
  emails: string[]
}

export interface InviteTeachersResult {
  invitations: OrganizationInvitation[]
  alreadyMembers: string[]
}

export interface TransferOwnershipRequest {
  membershipId: string
}

export interface AcceptOrganizationInvitationRequest {
  token: string
}
