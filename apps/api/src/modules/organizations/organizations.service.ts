import { HttpStatus, Injectable } from '@nestjs/common'
import type { MembershipRole, Organization, OrganizationMember, UserOrganization } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import { PrismaService } from '../../prisma/prisma.service'
import { UsersService } from '../users/users.service'
import {
  membershipSelect,
  organizationSelect,
  ownerFirstThenName,
  toOrganization,
  toOrganizationMember,
} from './organizations.mapper'

const notDeleted = { deletedAt: null }

/** Service for organizations */
@Injectable()
export class OrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
  ) {}

  /** List organizations for a user */
  async listForUser(userId: string): Promise<UserOrganization[]> {
    const memberships = await this.prisma.membership.findMany({
      where: { userId, organization: { deletedAt: null } },
      select: { role: true, organization: { select: { id: true, name: true } } },
      orderBy: { organization: { name: 'asc' } },
    })
    return memberships.map(({ role, organization }) => ({ id: organization.id, name: organization.name, role }))
  }

  /** `GET /organizations`: the organizations I belong to, sorted by name. */
  async listMine(userId: string): Promise<Organization[]> {
    const memberships = await this.prisma.membership.findMany({
      where: { userId, organization: notDeleted },
      select: { role: true, organization: { select: organizationSelect } },
      orderBy: { organization: { name: 'asc' } },
    })
    return memberships.map(({ role, organization }) => toOrganization(organization, role))
  }

  /** `GET /organizations/{id}`: one organization I belong to, else 404. */
  async getMine(organizationId: string, userId: string): Promise<Organization> {
    const membership = await this.prisma.membership.findFirst({
      where: { organizationId, userId, organization: notDeleted },
      select: { role: true, organization: { select: organizationSelect } },
    })
    if (!membership) throw organizationNotFound()

    return toOrganization(membership.organization, membership.role)
  }

  /** `GET /organizations/{id}/members`: the teachers of the organization, the Owner first, then by name. */
  async listMembers(organizationId: string): Promise<OrganizationMember[]> {
    const memberships = await this.prisma.membership.findMany({
      where: { organizationId },
      select: membershipSelect,
    })
    const people = await this.users.getSummaries(memberships.map((membership) => membership.userId))
    const personById = new Map(people.map((person) => [person.id, person]))

    const members: OrganizationMember[] = []
    for (const membership of memberships) {
      const person = personById.get(membership.userId)
      if (person) members.push(toOrganizationMember(membership, person))
    }
    return members.sort(ownerFirstThenName)
  }

  /** `POST /organizations`: creates the organization with me as its Owner. */
  async create(userId: string, name: string): Promise<Organization> {
    const organization = await this.prisma.organization.create({
      data: {
        name,
        memberships: { create: { userId, role: 'owner' } },
      },
      select: organizationSelect,
    })
    return toOrganization(organization, 'owner')
  }

  /**
   * The organization if found, and not suspended.
   */
  async requireWritable(organizationId: string): Promise<{ id: string; name: string }> {
    const organization = await this.prisma.organization.findFirst({
      where: { id: organizationId, ...notDeleted },
      select: { id: true, name: true, status: true },
    })
    if (!organization) throw organizationNotFound()
    if (organization.status === 'suspended') {
      throw new AppError(HttpStatus.CONFLICT, 'ORGANIZATION_SUSPENDED', 'This organization is suspended, so it cannot be changed.')
    }
    return { id: organization.id, name: organization.name }
  }

  /** My role in an organization */
  async getMembership(organizationId: string, userId: string): Promise<{ role: MembershipRole } | null> {
    return this.prisma.membership.findFirst({
      where: { organizationId, userId, organization: notDeleted },
      select: { role: true },
    })
  }

  /** False when the organization is suspended or deleted */
  async isActive(organizationId: string): Promise<boolean> {
    const activeCount = await this.prisma.organization.count({
      where: { id: organizationId, status: 'active', ...notDeleted },
    })
    return activeCount === 1
  }
}

export function organizationNotFound(): AppError {
  return new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Organization not found.')
}
