import { Injectable } from '@nestjs/common'
import type { MembershipRole, Organization, OrganizationStatus, UserOrganization } from '@evalune/contracts'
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
  /** Lock the organization row in the caller's transaction (Exam, Organization, Invitation, Attempt order). */
  async lockForAttempt(tx: Prisma.TransactionClient, organizationId: string): Promise<void> {
    await tx.$queryRaw`SELECT id FROM organizations WHERE id = ${organizationId}::uuid FOR UPDATE`
  }

  async listForUser(userId: string): Promise<UserOrganization[]> {
    const memberships = await this.prisma.membership.findMany({
      where: { userId, organization: { deletedAt: null } },
      select: { role: true, organization: { select: { id: true, name: true } } },
      orderBy: { organization: { name: 'asc' } },
    })
    return memberships.map(({ role, organization }) => ({ id: organization.id, name: organization.name, role }))
  }

  /** The organizations a teacher's list reads: all of mine, or only `organizationId` when I belong to it. */
  async scopeForUser(userId: string, organizationId?: string): Promise<string[]> {
    const mine = (await this.listForUser(userId)).map((organization) => organization.id)
    if (organizationId === undefined) return mine
    if (!mine.includes(organizationId)) throw organizationNotFound()
    return [organizationId]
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
        userIds: await this.memberIds(tx, organizationId, ownerId),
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
    await this.softDelete(organization, {
      exceptUserId: ownerId,
      body: 'The Owner deleted this organization. Your account is not affected.',
    })
  }

  /**
   * `DELETE /admin/organizations/{id}` (Member 4's admin route): the same soft delete, also allowed when
   * the organization is suspended. Every member is told, since the admin is not one of them.
   */
  async deleteByAdmin(organizationId: string): Promise<{ id: string; name: string; deletedAt: string }> {
    const organization = await this.requireExisting(organizationId)
    const deletedAt = await this.softDelete(organization, {
      exceptUserId: null,
      body: 'An administrator deleted this organization. Your account is not affected.',
    })
    return { id: organization.id, name: organization.name, deletedAt: deletedAt.toISOString() }
  }

  /**
   * The one soft delete (O3), for the Owner and the admin routes: refused while an exam runs; then the
   * organization gets `deletedAt`, its memberships and pending invitations go, and the members are told.
   */
  private async softDelete(
    organization: { id: string; name: string },
    notice: { exceptUserId: string | null; body: string },
  ): Promise<Date> {
    const deletedAt = new Date()
    const sendNotifications = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.organization.updateMany({
        where: { id: organization.id, ...notDeleted },
        data: { deletedAt },
      })
      if (count === 0) throw organizationNotFound()
      // Claim the organization row first, then count after any concurrent publish commits.
      if (await this.exams.countActive({ organizationId: organization.id }, tx)) throw organizationHasActiveExams()

      const memberIds = await this.memberIds(tx, organization.id, notice.exceptUserId)
      await tx.membership.deleteMany({ where: { organizationId: organization.id } })
      await tx.organizationInvitation.deleteMany({ where: { organizationId: organization.id, status: 'pending' } })

      return this.notifications.notify(tx, {
        userIds: memberIds,
        category: 'update',
        type: 'organization.deleted',
        title: `${organization.name} was deleted`,
        body: notice.body,
        payload: { organizationId: organization.id },
      })
    })

    sendNotifications()
    return deletedAt
  }

  /** The organization if found, and not suspended */
  async requireWritable(organizationId: string, tx?: Prisma.TransactionClient): Promise<{ id: string; name: string }> {
    const organization = await this.requireExisting(organizationId, tx)
    if (organization.status === 'suspended') throw organizationSuspended()
    return { id: organization.id, name: organization.name }
  }

  /** Hold the organization row against suspension/deletion for the caller's Attempt transaction. */
  async assertActiveForAttempt(tx: Prisma.TransactionClient, organizationId: string): Promise<void> {
    const [locked] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM organizations WHERE id = ${organizationId}::uuid FOR SHARE
    `
    if (!locked) throw organizationNotFound()
    await this.requireWritable(organizationId, tx)
  }

  /** The organization, suspended or not; `404` when it doesn't exist or was deleted. */
  async requireExisting(
    organizationId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<{ id: string; name: string; status: OrganizationStatus }> {
    const organization = await (tx ?? this.prisma).organization.findFirst({
      where: { id: organizationId, ...notDeleted },
      select: { id: true, name: true, status: true },
    })
    if (!organization) throw organizationNotFound()
    return organization
  }

  /** My role in an organization */
  async getMembership(
    organizationId: string,
    userId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<{ role: MembershipRole } | null> {
    return (tx ?? this.prisma).membership.findFirst({
      where: { organizationId, userId, organization: notDeleted },
      select: { role: true },
    })
  }

  /** Serialize publication access checks with membership removal and organization suspension. */
  async assertPublicationAccess(tx: Prisma.TransactionClient, organizationId: string, userId: string): Promise<void> {
    const [organization] = await tx.$queryRaw<{ id: string; status: OrganizationStatus }[]>`
      SELECT id, status FROM organizations
      WHERE id = ${organizationId}::uuid AND deleted_at IS NULL FOR SHARE
    `
    const [membership] = await tx.$queryRaw<{ role: MembershipRole }[]>`
      SELECT role FROM memberships
      WHERE organization_id = ${organizationId}::uuid AND user_id = ${userId}::uuid FOR SHARE
    `
    if (!organization || !membership) throw organizationNotFound()
    if (organization.status === 'suspended') throw organizationSuspended()
  }

  /** Names by id, deleted organizations included: past exams keep showing where they came from. */
  async getNames(organizationIds: string[]): Promise<Map<string, string>> {
    if (organizationIds.length === 0) return new Map()

    const rows = await this.prisma.organization.findMany({
      where: { id: { in: organizationIds } },
      select: { id: true, name: true },
    })
    return new Map(rows.map((row) => [row.id, row.name]))
  }

  /** Platform statistics: organizations created in the range, and how many existed before it. Deleted ones left out. */
  async listCreatedBetween(range: { from: Date; until: Date }): Promise<{ created: Date[]; before: number }> {
    const [rows, before] = await Promise.all([
      this.prisma.organization.findMany({ where: { ...notDeleted, createdAt: { gte: range.from, lt: range.until } }, select: { createdAt: true } }),
      this.prisma.organization.count({ where: { ...notDeleted, createdAt: { lt: range.from } } }),
    ])
    return { created: rows.map((row) => row.createdAt), before }
  }

  async activeIds(ids: string[]): Promise<Set<string>> {
    if (!ids.length) return new Set()
    const rows = await this.prisma.organization.findMany({
      where: { id: { in: ids }, status: 'active', ...notDeleted },
      select: { id: true },
    })
    return new Set(rows.map(row => row.id))
  }

  /** False when the organization is suspended or deleted */
  async isActive(organizationId: string): Promise<boolean> {
    const activeCount = await this.prisma.organization.count({
      where: { id: organizationId, status: 'active', ...notDeleted },
    })
    return activeCount === 1
  }

  /** Everyone in the organization except the Owner who acts */
  /** Everyone in the organization, except the person who acted (when they are a member): they are told. */
  private async memberIds(tx: Prisma.TransactionClient, organizationId: string, exceptUserId: string | null): Promise<string[]> {
    const memberships = await tx.membership.findMany({
      where: { organizationId, ...(exceptUserId && { userId: { not: exceptUserId } }) },
      select: { userId: true },
    })
    return memberships.map((membership) => membership.userId)
  }
}
