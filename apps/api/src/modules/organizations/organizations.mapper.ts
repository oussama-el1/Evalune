import type { MembershipRole, Organization, OrganizationMember } from '@evalune/contracts'
import type { Prisma } from '../../generated/prisma/client'
import type { UserSummaryWithEmail } from '../users/users.types'

/** Shape of `Organization` answer. */
export const organizationSelect = {
  id: true,
  name: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { memberships: true } },
} satisfies Prisma.OrganizationSelect

export type OrganizationRow = Prisma.OrganizationGetPayload<{ select: typeof organizationSelect }>

export function toOrganization(row: OrganizationRow, myRole: MembershipRole): Organization {
  return {
    id: row.id,
    name: row.name,
    status: row.status,
    myRole,
    memberCount: row._count.memberships,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/** Shape of `OrganizationMember` answer. */
export const membershipSelect = {
  id: true,
  userId: true,
  role: true,
  createdAt: true,
} satisfies Prisma.MembershipSelect

export type MembershipRow = Prisma.MembershipGetPayload<{ select: typeof membershipSelect }>

export function toOrganizationMember(row: MembershipRow, person: UserSummaryWithEmail): OrganizationMember {
  return {
    id: row.id,
    user: { id: person.id, name: person.name, avatarUrl: person.avatarUrl },
    email: person.email,
    role: row.role,
    createdAt: row.createdAt.toISOString(),
  }
}

/** Sort order of the members table: the Owner first, then by name. */
export function ownerFirstThenName(a: OrganizationMember, b: OrganizationMember): number {
  if (a.role !== b.role) return a.role === 'owner' ? -1 : 1
  return a.user.name.localeCompare(b.user.name)
}
