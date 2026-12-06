import { Injectable } from '@nestjs/common'
import type { OrganizationMember } from '@evalune/contracts'
import type { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { ExamsService } from '../exams/exams.service'
import { NotificationsService } from '../notifications/notifications.service'
import { UsersService } from '../users/users.service'
import {
  invalidTransferTarget,
  memberHasActiveExams,
  membershipNotFound,
  noLongerOwner,
  ownerCannotBeRemoved,
} from './organization-errors'
import { membershipSelect, ownerFirstThenName, toOrganizationMember } from './organizations.mapper'
import { OrganizationsService } from './organizations.service'

/** The teachers of an organization: list them, hand over the Owner role (US-05, US-06). */
@Injectable()
export class OrganizationMembersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly organizations: OrganizationsService,
    private readonly users: UsersService,
    private readonly notifications: NotificationsService,
    private readonly exams: ExamsService,
  ) {}

  /** `GET /organizations/{id}/members`: the teachers of the organization, the Owner first, then by name. */
  async list(organizationId: string): Promise<OrganizationMember[]> {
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

  /**
   * `POST /organizations/{id}/transfer-ownership`
   */
  async transferOwnership(organizationId: string, ownerId: string, membershipId: string): Promise<void> {
    const organization = await this.organizations.requireWritable(organizationId)
    const target = await this.prisma.membership.findFirst({
      where: { id: membershipId, organizationId },
      select: { userId: true },
    })
    if (!target) throw invalidTransferTarget('Choose a teacher of this organization.')
    if (target.userId === ownerId) throw invalidTransferTarget('You are already the Owner.')

    const sendNotifications = await this.prisma.$transaction(async (tx) => {
      await this.demoteOwner(tx, organizationId, ownerId)
      await this.promoteToOwner(tx, organizationId, membershipId)

      return this.notifications.notify(tx, {
        userIds: [target.userId],
        category: 'update',
        type: 'organization.ownership_transferred',
        title: `You are now the Owner of ${organization.name}`,
        body: 'You can now invite and remove teachers, and change the organization settings.',
        payload: { organizationId },
        targetUrl: '/teacher/organization',
      })
    })

    sendNotifications()
  }

  /** `DELETE /organizations/{id}/members/{membershipId}` */
  async remove(organizationId: string, membershipId: string): Promise<void> {
    const organization = await this.organizations.requireWritable(organizationId)
    const membership = await this.prisma.membership.findFirst({
      where: { id: membershipId, organizationId },
      select: { userId: true, role: true },
    })
    if (!membership) throw membershipNotFound()
    if (membership.role === 'owner') throw ownerCannotBeRemoved()

    const sendNotifications = await this.prisma.$transaction(async (tx) => {
      const [locked] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM memberships
        WHERE id = ${membershipId}::uuid AND organization_id = ${organizationId}::uuid FOR UPDATE
      `
      if (!locked) throw membershipNotFound()
      if (await this.exams.countActive({ organizationId, ownerId: membership.userId }, tx)) {
        throw memberHasActiveExams()
      }
      const { count } = await tx.membership.deleteMany({
        where: { id: membershipId, organizationId, role: 'member' },
      })
      if (count === 0) throw membershipNotFound()

      return this.notifications.notify(tx, {
        userIds: [membership.userId],
        category: 'update',
        type: 'organization.member_removed',
        title: `You were removed from ${organization.name}`,
        body: 'You no longer have access to this organization. Your account is not affected.',
        payload: { organizationId },
      })
    })

    sendNotifications()
  }

  private async demoteOwner(tx: Prisma.TransactionClient, organizationId: string, ownerId: string): Promise<void> {
    const { count } = await tx.membership.updateMany({
      where: { organizationId, userId: ownerId, role: 'owner' },
      data: { role: 'member' },
    })
    if (count === 0) throw noLongerOwner()
  }

  private async promoteToOwner(tx: Prisma.TransactionClient, organizationId: string, membershipId: string): Promise<void> {
    const { count } = await tx.membership.updateMany({
      where: { id: membershipId, organizationId, role: 'member' },
      data: { role: 'owner' },
    })
    if (count === 0) throw invalidTransferTarget('This teacher is no longer in the organization.')
  }
}
