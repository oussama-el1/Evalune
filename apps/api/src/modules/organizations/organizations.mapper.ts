import type { MembershipRole, Organization } from '@evalune/contracts'
import type { Prisma } from '../../generated/prisma/client'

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
