import { Injectable } from '@nestjs/common'
import type { MembershipRole, Organization, UserOrganization } from '@evalune/contracts'
import type { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { ExamsService } from '../exams/exams.service'
import { NotificationsService } from '../notifications/notifications.service'
import { organizationHasActiveExams, organizationNotFound, organizationSuspended } from './organization-errors'
import { organizationSelect, toOrganization } from './organizations.mapper'

const notDeleted = { deletedAt: null }

/** Service for organizations */
@Injectable()
export class OrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exams: ExamsService,
    private readonly notifications: NotificationsService,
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

  /** `GET /organizations`: the organizations I belong to, sorted by name */
  async listMine(userId: string): Promise<Organization[]> {
    const memberships = await this.prisma.membership.findMany({
      where: { userId, organization: notDeleted },
      select: { role: true, organization: { select: organizationSelect } },
      orderBy: { organization: { name: 'asc' } },
    })
    return memberships.map(({ role, organization }) => toOrganization(organization, role))
  }

  /** `GET /organizations/{id}`: one organization I belong to, else 404 */
  async getMine(organizationId: string, userId: string): Promise<Organization> {
    const membership = await this.prisma.membership.findFirst({
      where: { organizationId, userId, organization: notDeleted },
      select: { role: true, organization: { select: organizationSelect } },
    })
    if (!membership) throw organizationNotFound()

    return toOrganization(membership.organization, membership.role)
  }

  /** `POST /organizations`: creates the organization with me as its Owner */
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
   * `PATCH /organizations/{id}`: renames the organization.
   */
  async rename(organizationId: string, ownerId: string, name: string): Promise<Organization> {
    const organization = await this.requireWritable(organizationId)
    if (organization.name === name) return this.getMine(organizationId, ownerId)

    const sendNotifications = await this.prisma.$transaction(async (tx) => {
      await tx.organization.update({ where: { id: organizationId }, data: { name } })

      return this.notifications.notify(tx, {
        userIds: await this.otherMemberIds(tx, organizationId, ownerId),
        category: 'update',
        type: 'organization.updated',
        title: `${organization.name} is now called ${name}`,
        body: 'The Owner renamed the organization.',
        payload: { organizationId },
      })
    })

    sendNotifications()
    return this.getMine(organizationId, ownerId)
  }

  /** `DELETE /organizations/{id}`: a soft delete */
  async delete(organizationId: string, ownerId: string): Promise<void> {
    const organization = await this.requireWritable(organizationId)

    const activeExams = await this.exams.countActive({ organizationId })
    if (activeExams > 0) throw organizationHasActiveExams()

    const sendNotifications = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.organization.updateMany({
        where: { id: organizationId, ...notDeleted },
        data: { deletedAt: new Date() },
      })
      if (count === 0) throw organizationNotFound()

      const otherMemberIds = await this.otherMemberIds(tx, organizationId, ownerId)
      await tx.membership.deleteMany({ where: { organizationId } })
      await tx.organizationInvitation.deleteMany({ where: { organizationId, status: 'pending' } })

      return this.notifications.notify(tx, {
        userIds: otherMemberIds,
        category: 'update',
        type: 'organization.deleted',
        title: `${organization.name} was deleted`,
        body: 'The Owner deleted this organization. Your account is not affected.',
        payload: { organizationId },
      })
    })

    sendNotifications()
  }

  /** The organization if found, and not suspended */
  async requireWritable(organizationId: string): Promise<{ id: string; name: string }> {
    const organization = await this.prisma.organization.findFirst({
      where: { id: organizationId, ...notDeleted },
      select: { id: true, name: true, status: true },
    })
    if (!organization) throw organizationNotFound()
    if (organization.status === 'suspended') throw organizationSuspended()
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

  /** Everyone in the organization except the Owner who acts */
  private async otherMemberIds(tx: Prisma.TransactionClient, organizationId: string, ownerId: string): Promise<string[]> {
    const memberships = await tx.membership.findMany({
      where: { organizationId, userId: { not: ownerId } },
      select: { userId: true },
    })
    return memberships.map((membership) => membership.userId)
  }
}
